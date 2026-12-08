const steps = Array.from(document.querySelectorAll("[data-step]"));

function showStep(current) {
  for (const step of steps) {
    const active = step === current;
    step.setAttribute("aria-expanded", String(active));
    document.getElementById(step.getAttribute("aria-controls")).hidden = !active;
  }
}

for (const [index, step] of steps.entries()) {
  step.addEventListener("click", () => showStep(step));
  step.addEventListener("keydown", event => {
    const nextIndex = {
      ArrowDown: (index + 1) % steps.length,
      ArrowUp: (index - 1 + steps.length) % steps.length,
      Home: 0,
      End: steps.length - 1,
    }[event.key];
    if (nextIndex === undefined) return;
    event.preventDefault();
    const next = steps[nextIndex];
    showStep(next);
    next.focus();
  });
}

const map = document.querySelector("[data-signal-map]");
if (map) {
  const providers = Array.from(map.querySelectorAll("[data-provider]"));
  const description = document.querySelector("[data-connection-description]");
  const fullDescription = description.querySelector("[data-description-full]");
  const compactDescription = description.querySelector("[data-description-compact]");
  for (const provider of providers) {
    provider.addEventListener("click", () => {
      for (const button of providers) button.setAttribute("aria-pressed", String(button === provider));
      fullDescription.textContent = provider.dataset.description;
      compactDescription.textContent = provider.dataset.compactDescription;
    });
  }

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

  function syncMotion(minimumDelay = 800) {
    if (!visible || motion.matches || document.hidden) {
      window.clearTimeout(timer);
      timer = undefined;
      stopPulse();
    } else if (timer === undefined && !activeProvider) {
      timer = window.setTimeout(startPulse, minimumDelay + Math.random() * 2000);
    }
  }

  light.addEventListener("animationend", event => {
    if (event.animationName !== "connection-travel") return;
    stopPulse();
    syncMotion(2200);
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

const mobileMenu = document.querySelector(".mobile-nav");
if (mobileMenu) {
  mobileMenu.addEventListener("click", event => {
    if (event.target.closest("a")) mobileMenu.open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && mobileMenu.open) {
      mobileMenu.open = false;
      mobileMenu.querySelector("summary").focus();
    }
  });
  document.addEventListener("click", event => {
    if (mobileMenu.open && !mobileMenu.contains(event.target)) mobileMenu.open = false;
  });
}

const viewer = document.querySelector(".screenshot-viewer");
if (viewer && typeof viewer.showModal === "function") {
  const image = viewer.querySelector("img");
  const showScreenshot = (src, alt) => {
    image.src = src;
    image.alt = alt;
    viewer.showModal();
  };
  const workflowButton = document.querySelector("[data-open-screenshot]");
  workflowButton.hidden = false;
  workflowButton.addEventListener("click", () => {
    const current = document.querySelector(".scene:not([hidden]) .scene-shot");
    showScreenshot(current.src, current.alt);
  });
}
