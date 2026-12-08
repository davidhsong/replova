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
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) =>
      map.classList.toggle("is-visible", entry.isIntersecting), { threshold: .3 });
    observer.observe(map);
  } else {
    map.classList.add("is-visible");
  }

  const providers = map.querySelectorAll("[data-provider]");
  const description = document.querySelector("[data-connection-description]");
  for (const provider of providers) {
    provider.addEventListener("click", () => {
      for (const button of providers) button.setAttribute("aria-pressed", String(button === provider));
      description.textContent = provider.dataset.description;
    });
  }

  const motion = map.querySelector("[data-connection-motion]");
  motion.hidden = false;
  motion.addEventListener("click", () => {
    const paused = map.classList.toggle("is-paused");
    motion.textContent = paused ? "Play animation" : "Pause animation";
  });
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
  const connectionsButton = document.querySelector("[data-open-connections]");
  connectionsButton.hidden = false;
  connectionsButton.addEventListener("click", () => {
    showScreenshot("/v5/media/landing-current/connections.webp", "Current Replova Connections catalog grouped by category.");
  });
}
