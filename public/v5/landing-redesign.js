const dashboardPreview = document.querySelector("[data-dashboard-preview]");
if (dashboardPreview) {
  const backdrop = dashboardPreview.closest(".hero-visual");
  const lightBackdrop = backdrop.querySelector(".hero-backdrop-light");
  let visible = false;
  let themeFade;
  function notifyPreview() {
    dashboardPreview.contentWindow?.postMessage({ type: "replova:preview-visibility", visible }, location.origin);
  }
  dashboardPreview.addEventListener("load", () => {
    themeFade?.cancel();
    backdrop.dataset.sampleTheme = "dark";
    notifyPreview();
  });
  dashboardPreview.addEventListener("replova:preview-theme", ({ detail }) => {
    const style = getComputedStyle(lightBackdrop);
    const from = Number(style.opacity);
    themeFade?.cancel();
    backdrop.dataset.sampleTheme = detail.theme;
    const to = detail.theme === "light" ? 1 : 0;
    if (detail.duration && from !== to && style.display !== "none") {
      themeFade = lightBackdrop.animate([{ opacity: from }, { opacity: to }], {
        duration: detail.duration, easing: "ease-in-out",
      });
      themeFade.startTime = detail.startTime - performance.timeOrigin;
    }
  });
  if ("ResizeObserver" in window) {
    const size = new ResizeObserver(([entry]) => {
      dashboardPreview.style.setProperty("--sample-scale", String(entry.contentRect.width / 1280));
    });
    size.observe(dashboardPreview.parentElement);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= .25;
    notifyPreview();
  }, { threshold: .25 });
  observer.observe(dashboardPreview);
}

const map = document.querySelector("[data-signal-map]");
if (map) {
  const providers = Array.from(map.querySelectorAll("[data-provider]"));
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const light = map.querySelector(".connection-light");
  const activeTrack = map.querySelector("[data-active-track]");
  const queue = [];
  let visible = !("IntersectionObserver" in window);
  let timer;
  let activeProvider;
  let previousProvider;

  function nextProvider() {
    if (queue.length === 0) {
      queue.push(...providers);
      for (let last = queue.length - 1; last > 0; last--) {
        const other = Math.floor(Math.random() * (last + 1));
        [queue[last], queue[other]] = [queue[other], queue[last]];
      }
      if (queue.at(-1) === previousProvider) queue.unshift(queue.pop());
    }
    return queue.pop();
  }

  function startPulse() {
    timer = undefined;
    activeProvider = nextProvider();
    previousProvider = activeProvider;
    activeTrack.setAttribute("href", "#connection-" + activeProvider.dataset.provider);
    activeProvider.classList.add("is-pulsing");
    map.classList.add("is-pulsing");
  }

  function stopPulse() {
    activeProvider?.classList.remove("is-pulsing");
    activeProvider = undefined;
    map.classList.remove("is-pulsing");
  }

  function syncMotion(delay = 450) {
    if (!visible || motion.matches || document.hidden) {
      window.clearTimeout(timer);
      timer = undefined;
      queue.length = 0;
      stopPulse();
    } else if (timer === undefined && !activeProvider) {
      timer = window.setTimeout(startPulse, delay);
    }
  }

  light.addEventListener("animationend", event => {
    if (event.animationName !== "connection-travel") return;
    stopPulse();
    syncMotion(queue.length ? 160 : 1450);
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncMotion();
    }, { threshold: .3 });
    observer.observe(map);
  }
  motion.addEventListener("change", () => syncMotion());
  document.addEventListener("visibilitychange", () => syncMotion());
  syncMotion();
}

function animateOutline(light, circuit, disclosure) {
  const path = light.querySelector("rect");
  const head = light.querySelector("[data-light-head]");
  const tail = light.querySelector("[data-light-tail]");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = !("IntersectionObserver" in window);
  let perimeter = 0;
  let pixelsPerMillisecond = 0;
  let progress = .21;
  let frame;
  let lastTime;

  const syncLightSpeed = () => {
    const circuitHeight = circuit.getBoundingClientRect().height;
    perimeter = path.getTotalLength();
    const styles = getComputedStyle(circuit);
    const sweepDistance = parseFloat(styles.getPropertyValue("--connection-sweep-distance"));
    const pulseDuration = parseFloat(styles.getPropertyValue("--connection-pulse-duration"));
    const pixels = sweepDistance * circuitHeight / circuit.viewBox.baseVal.height;
    // The connector light travels during the middle 67% of its pulse.
    pixelsPerMillisecond = pixels / (pulseDuration * 670);
  };

  const placeLight = (spot, distance) => {
    const { x, y } = path.getPointAtLength(distance % perimeter);
    spot.setAttribute("cx", x);
    spot.setAttribute("cy", y);
  };

  const animateBorder = now => {
    if (disclosure && !disclosure.open) {
      syncBorderMotion();
      return;
    }
    if (perimeter) {
      const elapsed = Math.min(now - (lastTime ?? now), 50);
      progress = (progress - elapsed * pixelsPerMillisecond / perimeter + 1) % 1;
      const distance = progress * perimeter;
      placeLight(head, distance);
      placeLight(tail, distance + 24);
    }
    lastTime = now;
    frame = requestAnimationFrame(animateBorder);
  };

  const syncBorderMotion = () => {
    const active = visible && !reducedMotion.matches && (!disclosure || disclosure.open);
    if (active && frame === undefined) {
      frame = requestAnimationFrame(animateBorder);
    } else if (!active) {
      cancelAnimationFrame(frame);
      frame = undefined;
      lastTime = undefined;
    }
  };

  const observeBorder = new ResizeObserver(syncLightSpeed);
  observeBorder.observe(light);
  observeBorder.observe(circuit);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncBorderMotion();
    });
    observer.observe(disclosure || light);
  }
  disclosure?.addEventListener("toggle", syncBorderMotion);
  reducedMotion.addEventListener("change", syncBorderMotion);
  syncBorderMotion();
}

const faqAnswers = Array.from(document.querySelectorAll(".faq-list details"));
const comparisonLight = document.querySelector(".comparison-light");
const circuit = map?.querySelector(".connection-circuit");
if (comparisonLight && circuit && "ResizeObserver" in window) {
  animateOutline(comparisonLight, circuit);
  for (const [index, disclosure] of faqAnswers.entries()) {
    const light = comparisonLight.cloneNode(false);
    // Each copy needs its own SVG path, mask, and gradient references.
    light.innerHTML = comparisonLight.innerHTML.replace(/(id="|#)comparison-light-/g, `$1faq-light-${index + 1}-`);
    disclosure.parentElement.append(light);
    animateOutline(light, circuit, disclosure);
  }
}

if (faqAnswers.length) {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let requestedAnswer;
  let transition;

  function animateAnswer(disclosure, open) {
    const start = disclosure.getBoundingClientRect().height;
    transition?.animation.cancel();
    if (open) disclosure.open = true;
    const end = open ? disclosure.getBoundingClientRect().height : disclosure.querySelector("summary").getBoundingClientRect().height;
    disclosure.dataset.animating = "";
    const animation = disclosure.animate([{ height: `${start}px` }, { height: `${end}px` }], {
      duration: open ? 300 : 200,
      easing: "cubic-bezier(.25,.7,.25,1)",
      fill: "both",
    });
    transition = { animation, open };
    animation.onfinish = () => {
      disclosure.open = open;
      delete disclosure.dataset.animating;
      animation.cancel();
      transition = undefined;
      syncAnswers();
    };
  }

  function syncAnswers() {
    const openAnswer = faqAnswers.find(answer => answer.open);
    if (openAnswer && openAnswer !== requestedAnswer) {
      if (transition?.open !== false) animateAnswer(openAnswer, false);
    } else if (requestedAnswer && (!openAnswer || transition?.open === false)) {
      animateAnswer(requestedAnswer, true);
    }
  }

  for (const answer of faqAnswers) {
    answer.querySelector("summary").addEventListener("click", event => {
      if (reducedMotion.matches || !answer.animate) return;
      event.preventDefault();
      const current = transition ? requestedAnswer : faqAnswers.find(item => item.open);
      requestedAnswer = current === answer ? undefined : answer;
      syncAnswers();
    });
  }
}

const issueSequence = document.querySelector("[data-issue-sequence]");
if (issueSequence) {
  const diagram = issueSequence.querySelector(".issue-diagram");
  const result = issueSequence.querySelector(".issue-result");
  const logo = result.querySelector(".issue-logo");
  const wire = result.querySelector(".issue-wire");
  const card = result.querySelector(".issue-finding");
  const trace = result.querySelector(".issue-end-trace");
  const paths = Array.from(trace.querySelectorAll("[data-issue-trace-path]"));
  const spots = Array.from(trace.querySelectorAll("[data-issue-trace-spot]"));
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let lengths = [];
  let frame;

  function measureTrace() {
    const logoStyle = getComputedStyle(logo);
    const cardStyle = getComputedStyle(card);
    const center = parseFloat(cardStyle.width) / 2;
    const logoHeight = parseFloat(logoStyle.height);
    const wireHeight = parseFloat(getComputedStyle(wire).height);
    const logoTop = .5;
    const logoBottom = logoHeight - .5;
    const cardTop = logoHeight + wireHeight + .5;
    const cardBottom = logoHeight + wireHeight + parseFloat(cardStyle.height) - .5;
    const logoCorner = parseFloat(logoStyle.borderTopLeftRadius) - .5;
    const cardCorner = parseFloat(cardStyle.borderTopLeftRadius) - .5;
    lengths = paths.map((path, index) => {
      const side = index === 0 ? -1 : 1;
      const logoEdge = center + side * (parseFloat(logoStyle.width) / 2 - .5);
      const cardEdge = center + side * (center - .5);
      const logoTurn = logoEdge - side * logoCorner;
      const cardTurn = cardEdge - side * cardCorner;
      path.setAttribute("d", [
        `M ${center} ${logoTop} H ${logoTurn}`,
        `Q ${logoEdge} ${logoTop} ${logoEdge} ${logoTop + logoCorner}`,
        `V ${logoBottom - logoCorner} Q ${logoEdge} ${logoBottom} ${logoTurn} ${logoBottom}`,
        `H ${center} V ${cardTop} H ${cardTurn}`,
        `Q ${cardEdge} ${cardTop} ${cardEdge} ${cardTop + cardCorner}`,
        `V ${cardBottom - cardCorner} Q ${cardEdge} ${cardBottom} ${cardTurn} ${cardBottom} H ${center}`,
      ].join(" "));
      return path.getTotalLength();
    });
  }

  function drawTrace() {
    const progress = parseFloat(getComputedStyle(diagram).getPropertyValue("--issue-progress"));
    const traceStart = .77;
    const traceArrival = .965;
    const traceEnd = .991;
    const tracing = progress >= traceStart && progress < traceEnd;
    trace.classList.toggle("is-tracing", tracing);
    if (tracing) {
      const position = Math.min(1, (progress - traceStart) / (traceArrival - traceStart));
      const fade = Math.max(0, (progress - traceArrival) / (traceEnd - traceArrival));
      trace.style.opacity = String(1 - fade * fade * (3 - 2 * fade));
      for (const [index, path] of paths.entries()) {
        const point = path.getPointAtLength(position * lengths[index]);
        spots[index].setAttribute("cx", point.x);
        spots[index].setAttribute("cy", point.y);
      }
    }
    frame = requestAnimationFrame(drawTrace);
  }

  function syncIssueTrace() {
    if (issueSequence.classList.contains("is-playing") && !reducedMotion.matches) {
      if (frame === undefined) {
        measureTrace();
        frame = requestAnimationFrame(drawTrace);
      }
    } else {
      cancelAnimationFrame(frame);
      frame = undefined;
      trace.classList.remove("is-tracing");
    }
  }

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(measureTrace);
    observer.observe(result);
  }
  if ("IntersectionObserver" in window) {
    issueSequence.classList.add("is-armed");
    const observer = new IntersectionObserver(([entry]) => {
      const visible = entry.intersectionRatio >= .3;
      issueSequence.classList.toggle("is-playing", visible);
      if (visible) issueSequence.classList.remove("is-armed");
      syncIssueTrace();
    }, { threshold: .3 });
    observer.observe(issueSequence);
  } else {
    issueSequence.classList.add("is-playing");
    syncIssueTrace();
  }
  reducedMotion.addEventListener("change", syncIssueTrace);
}

function glideHighlight(scope, itemSelector) {
  const highlight = scope.querySelector(":scope > [data-nav-highlight]");
  const clear = () => scope.classList.remove("has-highlight");
  const pointTo = item => {
    if (!highlight.offsetWidth) return;
    const scopeBox = scope.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    highlight.style.setProperty("--hover-x", itemBox.left - scopeBox.left - scope.clientLeft + "px");
    highlight.style.setProperty("--hover-y", itemBox.top - scopeBox.top - scope.clientTop
      + (itemBox.height - highlight.offsetHeight) / 2 + "px");
    highlight.style.setProperty("--hover-scale", itemBox.width / highlight.offsetWidth);
    if (scope.matches(".solutions-links")) {
      highlight.style.setProperty("--hover-row-scale", (itemBox.height - 2) / highlight.offsetHeight);
    }
    if (!scope.classList.contains("has-highlight")) {
      // Place the outline before enabling transitions so first contact is immediate.
      highlight.getBoundingClientRect();
      scope.classList.add("has-highlight");
    }
  };

  scope.dataset.motionReady = "";
  for (const item of scope.querySelectorAll(itemSelector)) {
    item.addEventListener("pointerenter", event => {
      if (event.pointerType !== "touch") pointTo(item);
    });
    item.addEventListener("focus", () => pointTo(item));
  }
  scope.addEventListener("pointerleave", () => {
    const focused = scope.querySelector(itemSelector + ":focus-visible");
    if (focused) pointTo(focused);
    else clear();
  });
  scope.addEventListener("focusout", event => {
    if (!event.relatedTarget?.closest(itemSelector)) clear();
  });
  return clear;
}

const navigation = document.querySelector("[data-landing-nav]");
const desktopSolutions = navigation?.querySelector(".nav-left .solutions-menu");
if (navigation && desktopSolutions) {
  const clearNavHighlight = glideHighlight(navigation, "[data-nav-item]");
  const brand = navigation.querySelector(".nav-wordmark");
  const summary = desktopSolutions.querySelector("summary");
  brand.addEventListener("pointerenter", clearNavHighlight);
  brand.addEventListener("focus", clearNavHighlight);

  desktopSolutions.addEventListener("pointerenter", event => {
    if (event.pointerType === "mouse") desktopSolutions.open = true;
  });
  desktopSolutions.addEventListener("pointerleave", event => {
    if (event.pointerType === "mouse" && !desktopSolutions.querySelector(":focus-visible")) {
      desktopSolutions.open = false;
    }
  });
  summary.addEventListener("click", event => {
    if (event.detail > 0 && desktopSolutions.matches(":hover") && matchMedia("(hover: hover)").matches) {
      event.preventDefault();
      desktopSolutions.open = true;
    }
  });
  desktopSolutions.addEventListener("focusout", event => {
    if (!desktopSolutions.contains(event.relatedTarget) && !desktopSolutions.matches(":hover")) {
      desktopSolutions.open = false;
    }
  });
}

for (const list of document.querySelectorAll(".solutions-links")) {
  glideHighlight(list, "[data-solution-item]");
}

const disclosures = Array.from(document.querySelectorAll("[data-nav-disclosure]"));
document.addEventListener("click", event => {
  for (const disclosure of disclosures) {
    if (!disclosure.contains(event.target) || event.target.closest("a")) disclosure.open = false;
  }
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const disclosure = document.activeElement?.closest("[data-nav-disclosure][open]");
  if (disclosure) {
    disclosure.open = false;
    disclosure.querySelector("summary").focus();
  } else if (desktopSolutions?.open && desktopSolutions.matches(":hover")) {
    desktopSolutions.open = false;
  }
});
