"use strict";

// Move the pixels in the original halftone. All views share one decoded image.
const pixelFields = (() => {
  const texture = new Image();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const controllers = new Map();
  const shapes = {
    overview: [0, 0], feedback: [0.84, -0.57], evidence: [-0.6, -0.84],
    plan: [-0.88, 0.66], outcome: [0.62, 0.94],
    tap: [-0.48, 0.45], dot: [0.54, -0.5], counter: [0.22, 0.28]
  };
  const resize = new ResizeObserver(entries => {
    for (const entry of entries) controllers.get(entry.target).refresh();
  });
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) controllers.get(entry.target).visible(entry.isIntersecting);
  });

  function formation(key, highlighted) {
    const words = key.split("-");
    const stage = words.find(word => Object.hasOwn(shapes, word)) || "overview";
    const [x, y] = shapes[stage];
    const locationOffset = words.includes("desk") ? 0.19 : words.includes("checkout") ? -0.22 : 0;
    const alternate = words.includes("alt") ? 0.35 : 0;
    return [x + locationOffset + alternate + (highlighted ? 0.48 : 0),
            y - locationOffset + alternate - (highlighted ? 0.35 : 0)];
  }

  // A single textured triangle deforms the large surfaces on the compositor.
  // Thumbnails and browsers without WebGL use the same mapping in Canvas 2D.
  function makeShaderRenderer(canvas) {
    const gl = canvas.getContext("webgl", {alpha:false, antialias:false, depth:false,
      stencil:false, preserveDrawingBuffer:true, powerPreference:"low-power"});
    if (!gl) return null;
    const program = gl.createProgram();
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader);
      gl.attachShader(program, shader); gl.deleteShader(shader);
    };
    compile(gl.VERTEX_SHADER, "attribute vec2 pos; varying vec2 uv; void main(){uv=vec2(pos.x,-pos.y)*0.5+0.5;gl_Position=vec4(pos,0.,1.);}");
    compile(gl.FRAGMENT_SHADER, [
      "precision highp float; varying vec2 uv; uniform sampler2D image;",
      "uniform vec2 shape; uniform vec2 crop; const float tau=6.28318530718;",
      "void main(){float x=shape.x,y=shape.y,u=uv.x;",
      "float zoom=1.+.34*abs(x)+.37*abs(y);",
      "float across=u+.041*x*sin(tau*u)+.024*y*sin(1.5*tau*u);",
      "float bend=.157*x*sin(tau*u+.64)+.168*y*cos(1.43*tau*u-.26);",
      "vec2 source=vec2(across-.5,(uv.y-.5+bend)/zoom);",
      "gl_FragColor=texture2D(image,vec2(.5)+crop*source);}"].join("\n"));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
      gl.deleteProgram(program); return null;
    }
    gl.useProgram(program);
    const mesh = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program,"pos");
    gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    const pixels = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const shape = gl.getUniformLocation(program,"shape");
    const crop = gl.getUniformLocation(program,"crop");
    let uploaded = false;
    return (x,y,sourceW,sourceH) => {
      if (!uploaded) {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
        uploaded = true;
      }
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(shape,x,y);
      gl.uniform2f(crop,sourceW / texture.naturalWidth,sourceH / texture.naturalHeight);
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }

  function mount(host) {
    let canvas = document.createElement("canvas");
    canvas.className = "pixelCanvas";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    let shader, ctx;
    function fallback() {
      const replacement = canvas.cloneNode(false);
      canvas.replaceWith(replacement); canvas = replacement;
      ctx = canvas.getContext("2d"); shader = null;
    }
    if (host.matches(".pixelMat,.productMain,.heroArt")) {
      shader = makeShaderRenderer(canvas);
      if (shader) canvas.addEventListener("webglcontextlost", () => {
        fallback(); needsPaint = true; refresh();
      }, {once:true});
    }
    if (!shader) fallback();
    if (!shader && !ctx) return {refresh(){}, visible(){}, select(){}};

    let key = host.dataset.pixelField, highlighted = false, inView = false;
    let [goalX, goalY] = formation(key, false);
    let x = 0, y = 0, vx = 0, vy = 0, frame = 0, last = 0;
    let needsPaint = true;

    function paint() {
      const w = canvas.width, h = canvas.height;
      const iw = texture.naturalWidth, ih = texture.naturalHeight;
      const scale = Math.max(w / iw, h / ih);
      const cropW = w / scale, cropH = h / scale;
      if (shader) { shader(x,y,cropW,cropH); return; }
      const left = (iw - cropW) / 2, top = (ih - cropH) / 2;
      // Each vertical strip samples a continuous, bounded deformation of the same
      // bitmap. Adjacent strips share horizontal endpoints, including at the edges.
      const tau = Math.PI * 2;
      const strip = Math.max(2, Math.round(w / 210));
      const zoom = 1 + 0.34 * Math.abs(x) + 0.37 * Math.abs(y);
      const sliceH = cropH / zoom;
      const travel = (cropH - sliceH) * 0.5;
      let sourceLeft = left;
      for (let col = 0; col < w; col += strip) {
        const right = Math.min(w, col + strip);
        const u = right / w;
        const mid = (col + right) * 0.5 / w;
        const flow = u + 0.041*x*Math.sin(tau*u) + 0.024*y*Math.sin(1.5*tau*u);
        const sourceRight = left + cropW * flow;
        const displacement = cropH / zoom * (0.157*x*Math.sin(tau*mid+0.64)
                              + 0.168*y*Math.cos(1.43*tau*mid-0.26));
        ctx.drawImage(texture, sourceLeft, top + travel + displacement,
                      sourceRight-sourceLeft, sliceH, col, 0, right-col, h);
        sourceLeft = sourceRight;
      }
    }

    function ready() {
      return inView && !document.hidden && texture.complete && texture.naturalWidth > 0;
    }

    function next(t) {
      frame = 0;
      if (!ready()) { last = 0; return; }
      // Critically damped spring: a new destination preserves current velocity.
      const dt = Math.max(0, (t - last) / 1000);
      const rate = 10, damping = Math.exp(-rate * dt);
      const dx = x - goalX, dy = y - goalY;
      const ax = vx + rate * dx, ay = vy + rate * dy;
      x = goalX + (dx + ax * dt) * damping;
      y = goalY + (dy + ay * dt) * damping;
      vx = (vx - rate * ax * dt) * damping;
      vy = (vy - rate * ay * dt) * damping;
      const settled = reduced.matches || (Math.abs(x-goalX)+Math.abs(y-goalY) < 0.001
                      && Math.abs(vx)+Math.abs(vy) < 0.012);
      if (settled) { x = goalX; y = goalY; vx = vy = 0; }
      paint();
      needsPaint = false;
      last = settled ? 0 : t;
      if (!settled) frame = requestAnimationFrame(next);
    }

    function refresh() {
      if (!ready()) {
        cancelAnimationFrame(frame); frame = 0; last = 0;
        return;
      }
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height) return;
      const density = Math.min(devicePixelRatio || 1, 1.5, 1440 / width, 1050 / height);
      const w = Math.max(1, Math.round(width*density)), h = Math.max(1, Math.round(height*density));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h; needsPaint = true;
      }
      if (reduced.matches) {
        cancelAnimationFrame(frame); frame = 0; last = 0; vx = vy = 0;
        x = goalX; y = goalY; paint(); needsPaint = false;
      } else if (!frame && (needsPaint || x !== goalX || y !== goalY)) {
        last = performance.now();
        frame = requestAnimationFrame(next);
      }
    }

    function select(newKey, emphasis = false) {
      if (key === newKey && highlighted === emphasis) return;
      key = newKey; highlighted = emphasis;
      host.dataset.pixelField = key;
      [goalX, goalY] = formation(key, emphasis);
      refresh();
    }

    if (host.matches(".deviceArt,.heroArt")) {
      const control = host.closest("a") || host;
      let over = false, focused = false;
      const update = () => select(key, over || focused);
      control.addEventListener("pointerenter", e => { over = e.pointerType !== "touch"; update(); });
      control.addEventListener("pointerleave", () => { over = false; update(); });
      control.addEventListener("focusin", () => { focused = true; update(); });
      control.addEventListener("focusout", e => { focused = control.contains(e.relatedTarget); update(); });
    }
    return {select, refresh, visible(value) { inView = value; refresh(); }};
  }

  for (const host of document.querySelectorAll("[data-pixel-field]")) {
    controllers.set(host, mount(host));
    resize.observe(host);
    visibility.observe(host);
  }
  const refreshAll = () => controllers.forEach(field => field.refresh());
  texture.addEventListener("load", refreshAll);
  texture.src = "/v5/media/pixel-field.webp";
  reduced.addEventListener("change", refreshAll);
  document.addEventListener("visibilitychange", refreshAll);
  return {select(host, key) { controllers.get(host)?.select(key); }};
})();
