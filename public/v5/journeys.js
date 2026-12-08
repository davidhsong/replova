"use strict";
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const page = document.body.dataset.page;
  const query = new URLSearchParams(location.search);
  const safeNext = value => {
    if (!value?.startsWith("/") || value.startsWith("//")) return "/dashboard";
    const url = new URL(value, location.origin);
    return url.origin === location.origin ? url.pathname + url.search + url.hash : "/dashboard";
  };
  const next = safeNext(query.get("next"));
  const endpoints = {
    signin: "/api/auth/password/login",
    signup: "/api/auth/signup",
    resend: "/api/auth/password/resend",
    recover: "/api/auth/password/recover",
    "reset-password": "/api/auth/password/update",
    "change-password": "/api/auth/password/update",
    signout: "/api/auth/session",
    "business-access": "/api/business-access",
  };
  const destinations = {
    signup: "/signin/verify",
    resend: "/signin/verify",
    recover: "/signin/reset-link-sent",
    "reset-password": "/signin/password-saved",
    "change-password": "/signin/password-saved",
    signout: "/signin",
  };
  const value = id => document.getElementById(id)?.value;
  function clearError(form) {
    form.querySelectorAll('[aria-invalid="true"]').forEach(input => input.removeAttribute("aria-invalid"));
    const error = $(".formError", form);
    error.hidden = true;
    error.textContent = "";
  }
  function fail(form, input, message) {
    clearError(form);
    const error = $(".formError", form);
    error.hidden = false;
    error.textContent = message;
    if (input) {
      input.setAttribute("aria-invalid", "true");
      input.focus();
    }
  }
  function validate(form) {
    for (const input of form.querySelectorAll("input,select,textarea")) {
      if (input.validity.valid) continue;
      const label = input.labels?.[0]?.textContent.trim() || "this field";
      const message = input.type === "radio" ? "Choose a rating from 1 to 5." :
        input.type === "email" ? "Enter a valid email address." : "Complete " + label.toLowerCase() + ".";
      fail(form, input, message);
      return false;
    }
    return true;
  }
  for (const toggle of document.querySelectorAll("[data-show]")) {
    toggle.addEventListener("click", () => {
      const input = document.getElementById(toggle.dataset.show);
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      toggle.textContent = show ? "Hide" : "Show";
      toggle.setAttribute("aria-pressed", String(show));
      toggle.setAttribute("aria-label", (show ? "Hide " : "Show ") + input.labels[0].textContent.toLowerCase());
    });
  }
  const signature = $(".signature");
  if (signature) {
    const resting = signature.dataset.pixelField;
    $(".portalCard").addEventListener("focusin", event => {
      if (event.target.matches("input,select,textarea")) pixelFields.select(signature, "evidence");
    });
    $(".portalCard").addEventListener("focusout", event => {
      if (!event.relatedTarget?.matches("input,select,textarea")) pixelFields.select(signature, resting);
    });
  }
  for (const form of document.querySelectorAll("form[data-flow]")) {
    const flow = form.dataset.flow;
    const fieldset = $("fieldset", form);
    const accountAction = $(".account-action button", form);
    function setDisabled(disabled) {
      fieldset.disabled = disabled;
      if(accountAction) accountAction.disabled = disabled;
    }
    setDisabled(false);
    form.addEventListener("input", () => clearError(form));
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (fieldset.disabled || !validate(form)) return;
      clearError(form);
      if (flow === "feedback") {
        location.assign("/feedback-preview/received");
        return;
      }
      const password = value("new-password") ?? value("password");
      const confirmation = value("confirm-password");
      if (confirmation !== undefined && password !== confirmation) {
        fail(form, $("#confirm-password", form), "Passwords must match.");
        return;
      }
      const endpoint = endpoints[flow];
      if (!endpoint) return;
      const fields = flow === "business-access" ? Object.fromEntries(new FormData(form)) : null;
      if (fields && event.submitter?.value === "decline") fields.action = "decline";
      setDisabled(true);
      form.setAttribute("aria-busy", "true");
      try {
        const response = await fetch(endpoint, {
          method: flow === "signout" ? "DELETE" : "POST",
          headers: { "Content-Type": "application/json" },
          body: flow === "signout" ? undefined : JSON.stringify(fields ?? {
            email: value("work-email"), password, confirmation, next,
            currentPassword: value("current-password"), nonce: value("password-nonce"),
          }),
        });
        const result = await response.json();
        if (!response.ok) {
          setDisabled(false);
          if (result.challenge === "nonce" && !$("#password-nonce", form)) {
            const wrapper = document.createElement("div");
            wrapper.className = "formField";
            wrapper.innerHTML = '<label for="password-nonce">Verification code</label><div class="inputWrap"><input id="password-nonce" autocomplete="one-time-code" required></div>';
            $(".formError", form).before(wrapper);
          }
          fail(form, result.challenge === "nonce" ? $("#password-nonce", form) :
            result.field === "password" ? $("#new-password", form) : null, result.error || "Please try again.");
          return;
        }
        for (const input of form.querySelectorAll("input")) input.value = "";
        const destination=flow === "signin" || flow === "business-access" ? safeNext(result.next) : destinations[flow];
        if(window.frameElement?.classList.contains("public-content-frame")) location.replace(destination);
        else location.assign(destination);
      } catch {
        setDisabled(false);
        fail(form, null, "The service could not be reached. Please try again.");
      } finally {
        form.removeAttribute("aria-busy");
      }
    });
  }
  function openBusinessInvitation() {
    const token = new URLSearchParams(location.hash.slice(1)).get("invite");
    if (token) {
      history.replaceState(history.state, "", location.pathname + location.search);
      fetch("/api/business-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open", token }),
      }).then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        location.replace(safeNext(result.next));
      }).catch(() => {
        const error = $("#invite-open-error");
        if (error) {
          error.textContent = "The invitation could not be opened. Reopen the emailed link or contact support.";
          error.hidden = false;
        }
      });
    }
  }
  if (page === "accept-invite") {
    window.addEventListener("hashchange", openBusinessInvitation);
    openBusinessInvitation();
  }
  if (page === "signin" || page === "create-account" || page === "expired-link") {
    const fragment = new URLSearchParams(location.hash.slice(1));
    const accessToken = fragment.get("access_token");
    const refreshToken = fragment.get("refresh_token");
    if (accessToken || refreshToken || fragment.has("error")) {
      history.replaceState(history.state, "", location.pathname + location.search);
      const expired = "/signin/expired?" + new URLSearchParams({ next, purpose: fragment.get("type") === "recovery" ? "recover" : "link" });
      if (!accessToken || !refreshToken) {
        location.replace(expired);
        return;
      }
      const form = $("form[data-flow]");
      if (form) $("fieldset", form).disabled = true;
      fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken, refreshToken, recovery: fragment.get("type") === "recovery" }),
      }).then(response => location.replace(response.ok ? (fragment.get("type") === "recovery" ? "/update-password" : next) : expired),
        () => location.replace(expired));
    } else if (page === "signin") {
      fetch("/api/auth/session", { cache: "no-store" }).then(async response => {
        if (response.ok && (await response.json()).authenticated) location.replace(next);
      }).catch(() => {});
    }
  }
})();
