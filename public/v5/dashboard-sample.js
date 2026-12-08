/* global ui, render */
{
  const root = document.documentElement;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(max-width:820px)");
  let visible;
  let navigationTimer;
  let assistantTimer;

  function cancelReveal() {
    clearTimeout(navigationTimer);
    clearTimeout(assistantTimer);
  }

  function showStage(stage, navigationOpen = false, assistantOpen = false) {
    root.dataset.sampleStage = stage;
    ui.mobile = navigationOpen && compact.matches;
    ui.chat = assistantOpen;
    ui.expanded = false;
    render();
  }

  function setVisible(next) {
    if (visible === next) return;
    visible = next;
    cancelReveal();
    if (!visible) {
      showStage("waiting");
    } else if (reducedMotion.matches) {
      showStage("ready");
    } else {
      showStage("console");
      navigationTimer = setTimeout(() => showStage("navigation", true), 360);
      assistantTimer = setTimeout(() => showStage("ready", false, true), 1040);
    }
  }

  function interruptReveal() {
    if (!visible || !["console", "navigation"].includes(root.dataset.sampleStage)) return;
    cancelReveal();
    root.dataset.sampleStage = "ready";
    document.querySelector(".sidebar")?.toggleAttribute("inert", compact.matches && !ui.mobile);
  }

  document.addEventListener("pointerdown", interruptReveal, true);
  document.addEventListener("keydown", interruptReveal, true);
  window.addEventListener("message", event => {
    if (event.source === parent && event.origin === location.origin &&
        event.data?.type === "replova:preview-visibility" && typeof event.data.visible === "boolean") {
      setVisible(event.data.visible);
    }
  });
  setVisible(parent === window);
}
