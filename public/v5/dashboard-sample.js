/* global db, icon, ui, render */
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
  const sidebar = document.querySelector(".sidebar");
  if (sidebar) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "sample-sidebar-toggle";
    toggle.dataset.act = "collapse";
    toggle.innerHTML = icon("chevron-left", 15);
    sidebar.after(toggle);
    const updateToggle = () => {
      const label = db.collapsed ? "Expand sidebar" : "Collapse sidebar";
      toggle.setAttribute("aria-expanded", String(!db.collapsed));
      toggle.setAttribute("aria-label", label);
      toggle.title = label;
    };
    updateToggle();
    new MutationObserver(updateToggle).observe(document.body, { attributeFilter: ["class"] });
  }
  const navigationDelay = 500;
  const navigationDuration = Number.parseFloat(getComputedStyle(root).getPropertyValue("--sample-nav-duration"));

  function cancelReveal() {
    clearTimeout(navigationTimer);
    clearTimeout(assistantTimer);
  }

  function showStage(stage, assistantOpen = false) {
    root.dataset.sampleStage = stage;
    if (ui.mobile || ui.chat !== assistantOpen || ui.expanded) {
      ui.mobile = false;
      ui.chat = assistantOpen;
      ui.expanded = false;
      render();
    }
    sidebar?.toggleAttribute("inert", compact.matches || stage === "waiting" || stage === "console");
  }

  function setVisible(next) {
    if (visible === next) return;
    visible = next;
    cancelReveal();
    if (!visible) {
      showStage("waiting");
    } else if (reducedMotion.matches) {
      showStage("ready", true);
    } else {
      showStage("console");
      navigationTimer = setTimeout(() => showStage("navigation"), navigationDelay);
      assistantTimer = setTimeout(() => showStage("ready", true), navigationDelay + navigationDuration + 40);
    }
  }

  function interruptReveal() {
    if (!visible || !["console", "navigation"].includes(root.dataset.sampleStage)) return;
    cancelReveal();
    root.dataset.sampleStage = "ready";
    sidebar?.toggleAttribute("inert", compact.matches && !ui.mobile);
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
