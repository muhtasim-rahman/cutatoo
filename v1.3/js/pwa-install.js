/* ===========================================================
   CUTATOO — pwa-install.js
=========================================================== */
(function () {
  "use strict";
  const S = window.Cutatoo;
  let deferredPrompt = null;

  function isStandalone() {
    return window.matchMedia && window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }

  function showBanner() {
    if (localStorage.getItem("cutatoo_install_dismissed") === "1") return;
    S.$("#installBanner").hidden = false;
  }

  function showInstalledBanner() {
    const banner = S.$("#installBanner");
    banner.classList.add("installed");
    S.$("#installBannerTitle").textContent = "Cutatoo installed ✓";
    S.$("#installBannerSub").textContent = "You can now launch it from your home screen";
    S.$("#installBannerBtn").hidden = true;
    banner.hidden = false;
    setTimeout(() => { banner.hidden = true; }, 3200);
  }

  function init() {
    if (isStandalone()) return; // already running as an installed app

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPrompt = e;
      showBanner();
    });

    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      showInstalledBanner();
    });

    S.$("#installBannerBtn").addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      S.$("#installBanner").hidden = true;
    });

    S.$("#installBannerClose").addEventListener("click", () => {
      S.$("#installBanner").hidden = true;
      localStorage.setItem("cutatoo_install_dismissed", "1");
    });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => { /* ignore in unsupported/sandboxed contexts */ });
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
