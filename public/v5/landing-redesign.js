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

  function syncMotion(minimumDelay = 450) {
    if (!visible || motion.matches || document.hidden) {
      window.clearTimeout(timer);
      timer = undefined;
      stopPulse();
    } else if (timer === undefined && !activeProvider) {
      timer = window.setTimeout(startPulse, minimumDelay + Math.random() * 1200);
    }
  }

  light.addEventListener("animationend", event => {
    if (event.animationName !== "connection-travel") return;
    stopPulse();
    syncMotion(900);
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

const navigation = document.querySelector("[data-landing-nav]");
if (navigation) {
  const highlight = navigation.querySelector("[data-nav-highlight]");
  const pointTo = link => {
    if (!highlight.offsetWidth) return;
    const offset = link.getBoundingClientRect().left - navigation.getBoundingClientRect().left - navigation.clientLeft;
    highlight.style.setProperty("--nav-hover-x", offset + "px");
    highlight.style.setProperty("--nav-hover-scale", link.offsetWidth / highlight.offsetWidth);
    navigation.classList.add("has-highlight");
  };

  navigation.dataset.motionReady = "";
  for (const link of navigation.querySelectorAll("[data-nav-item]")) {
    link.addEventListener("pointerenter", event => {
      if (event.pointerType !== "touch") pointTo(link);
    });
    link.addEventListener("focus", () => pointTo(link));
  }
  navigation.addEventListener("pointerleave", () => {
    const focused = navigation.querySelector("[data-nav-item]:focus-visible");
    if (focused) pointTo(focused);
    else navigation.classList.remove("has-highlight");
  });
  navigation.addEventListener("focusout", event => {
    if (!event.relatedTarget?.closest("[data-nav-item]")) navigation.classList.remove("has-highlight");
  });
  const brand = navigation.querySelector(".nav-wordmark");
  const clearHighlight = () => navigation.classList.remove("has-highlight");
  brand.addEventListener("pointerenter", clearHighlight);
  brand.addEventListener("focus", clearHighlight);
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
  }
});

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
