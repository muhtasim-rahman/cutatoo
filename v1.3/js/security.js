/* ===========================================================
   CUTATOO — security.js
   Blocks right-click, devtools shortcuts, and view-source on
   production-style origins. Fully disabled on whitelisted dev
   ports so local development is unaffected.

   NOTE: this is a deterrent, not real protection — anyone with
   browser devtools can still bypass it (disable JS, use an
   external inspector, etc). It just removes the casual/easy paths.
=========================================================== */
(function () {
  "use strict";

  const DEV_PORTS = ["9999", "1699", "3000", "5173", "8080", "8000"];

  function isDevContext() {
    const host = location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return DEV_PORTS.includes(location.port) || location.port === "";
    }
    return false;
  }

  if (isDevContext()) return; // no restrictions in local dev

  document.addEventListener("contextmenu", (e) => e.preventDefault());

  document.addEventListener("keydown", (e) => {
    const k = e.key;
    const blocked =
      k === "F12" ||
      (e.ctrlKey && e.shiftKey && ["I", "J", "C", "i", "j", "c"].includes(k)) ||
      (e.metaKey && e.altKey && ["I", "J", "C", "i", "j", "c"].includes(k)) ||
      (e.ctrlKey && ["U", "u"].includes(k)) ||
      (e.metaKey && ["U", "u"].includes(k));
    if (blocked) e.preventDefault();
  });

  document.addEventListener("dragstart", (e) => {
    if (e.target.tagName === "IMG") e.preventDefault();
  });
})();
