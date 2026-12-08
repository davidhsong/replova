/* global ui, render */
{
  const root = document.documentElement;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(max-width:820px)");
  if (typeof CSS.registerProperty === "function") {
    const colors = [
      "--canvas", "--sidebar", "--panel", "--subtle", "--line", "--ink", "--muted", "--faint",
      "--main", "--button-ink", "--focus", "--selected", "--ghost", "--green", "--green-bg", "--amber", "--amber-bg",
    ];
    const styles = getComputedStyle(root);
    for (const name of colors) {
      CSS.registerProperty({ name, syntax: "<color>", inherits: true, initialValue: styles.getPropertyValue(name).trim() });
    }
    root.style.setProperty("--sample-theme-colors", colors.join(", "));
  }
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
      navigationTimer = setTimeout(() => showStage("navigation", true), 520);
      assistantTimer = setTimeout(() => showStage("ready", false, true), 1500);
    }
  }

  function interruptReveal() {
    if (!visible || !["console", "navigation"].includes(root.dataset.sampleStage)) return;
    cancelReveal();
    root.dataset.sampleStage = "ready";
    document.querySelector(".sidebar")?.toggleAttribute("inert", compact.matches && !ui.mobile);
  }

  function keepOverviewStatic(event) {
    if (!event.target.closest("main summary, main select, main .pickerTrigger")) return;
    if (event.type === "keydown" && ["Tab", "Escape"].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  document.addEventListener("pointerdown", interruptReveal, true);
  document.addEventListener("keydown", interruptReveal, true);
  for (const event of ["pointerdown", "click", "keydown"]) {
    document.addEventListener(event, keepOverviewStatic, true);
  }
  window.addEventListener("message", event => {
    if (event.source === parent && event.origin === location.origin &&
        event.data?.type === "replova:preview-visibility" && typeof event.data.visible === "boolean") {
      setVisible(event.data.visible);
    }
  });
  setVisible(parent === window);
}
