/* ===========================================================
   CUTATOO — page-menu.js
=========================================================== */
(function () {
  "use strict";
  const S = window.Cutatoo;
  const DB = window.CutatooDB;

  async function refreshStorage() {
    const el = S.$("#menuStorageSub");
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        el.textContent = S.formatBytes(est.usage || 0) + " used locally";
        return;
      } catch (e) { /* fall through */ }
    }
    el.textContent = "Stored locally on this device";
  }

  async function refreshProfileName() {
    const saved = await DB.getMeta("displayName");
    S.$("#menuProfileName").textContent = saved || "You";
  }

  function refresh() {
    refreshStorage();
    refreshProfileName();
  }

  function wireSignIn() {
    S.$("#menuSignInRow").addEventListener("click", async () => {
      await S.showConfirm("Cloud sync", "Sign-in and cross-device sync are coming in a future update — Cutatoo currently keeps everything on this device.", "Got it");
    });
  }

  function wireImportCutatoo() {
    const input = S.$("#menuImportCutatooInput");
    S.$("#menuImportCutatooBtn").addEventListener("click", (e) => {
      e.preventDefault();
      input.click();
    });
    input.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const project = await window.CutatooFileFormat.importCutatoo(file);
        S.goToPage("projects");
        window.CutatooEditor.open(project.id);
      } catch (err) {
        await S.showConfirm("Couldn't open file", err.message || "This doesn't look like a valid .cutatoo project file.", "OK");
      }
      input.value = "";
    });
  }

  S.registerPage("menu", { refresh });
  document.addEventListener("DOMContentLoaded", () => { wireSignIn(); wireImportCutatoo(); });
})();
