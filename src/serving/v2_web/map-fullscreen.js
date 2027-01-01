/* CSS fullscreen fallback for browsers without element.requestFullscreen.
 * Treat the expanded map as a modal workspace: tab, touch and assistive
 * technology cannot reach the controls hidden behind it. */
"use strict";
window.createMapFocusScope = function createMapFocusScope(panel, toggle) {
  const changed = new Set();
  let active = false;
  const selector = "a[href],button,input,select,textarea,summary,[tabindex]";
  function focusables() {
    return [...panel.querySelectorAll(selector)].filter(el =>
      el.tabIndex >= 0 && !el.matches(":disabled") &&
      !el.closest("[inert],[hidden]") && el.getClientRects().length &&
      getComputedStyle(el).visibility !== "hidden");
  }
  function keydown(event) {
    if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
    // Browser tab order can skip Leaflet's custom controls or leave the
    // document entirely even when background content is inert. Explicitly
    // cycle the currently rendered controls, including a newly opened popup.
    event.preventDefault();
    const items = focusables(), current = document.activeElement;
    const direction = event.shiftKey ? -1 : 1;
    let index = items.indexOf(current);
    if (index < 0) index = event.shiftKey ? 0 : -1;
    for (let attempt=0; attempt<items.length; attempt++) {
      index = (index + direction + items.length) % items.length;
      items[index].focus();
      if (document.activeElement === items[index]) return;
    }
    toggle.focus({preventScroll:true});
  }
  function repairFocus() {
    if (active && !panel.contains(document.activeElement)) toggle.focus({preventScroll:true});
  }
  function focusin(event) {
    if (active && !panel.contains(event.target)) repairFocus();
  }
  // Leaflet can remove a focused marker or popup during a redraw. Some
  // engines silently reset activeElement to body without a focusin event.
  // Repair that gap only while this modal map scope is active.
  const observer = new MutationObserver(repairFocus);
  function focusout() { queueMicrotask(repairFocus); }
  return function setActive(value) {
    if (value === active) return;
    active = value;
    if (active) {
      for (let current = panel; current.parentElement; current = current.parentElement) {
        for (const sibling of current.parentElement.children) {
          if (sibling !== current && !sibling.inert && sibling instanceof HTMLElement) {
            sibling.inert = true;
            changed.add(sibling);
          }
        }
        if (current.parentElement === document.body) break;
      }
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      panel.setAttribute("aria-labelledby", panel.querySelector(".map-card-heading h2").id);
      document.addEventListener("keydown", keydown, true);
      document.addEventListener("focusin", focusin);
      panel.addEventListener("focusout", focusout);
      observer.observe(panel,{childList:true,subtree:true});
      toggle.focus({preventScroll:true});
    } else {
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("focusin", focusin);
      panel.removeEventListener("focusout", focusout);
      observer.disconnect();
      for (const sibling of changed) sibling.inert = false;
      changed.clear();
      panel.removeAttribute("role");
      panel.removeAttribute("aria-modal");
      panel.removeAttribute("aria-labelledby");
      toggle.focus({preventScroll:true});
    }
  };
};
