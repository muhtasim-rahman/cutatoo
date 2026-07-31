/* ===========================================================
   CUTATOO — page-settings.js
   Persisted preferences + the Settings screen (opened from Menu).
=========================================================== */
window.CutatooSettings = (function () {
  "use strict";
  const S = window.Cutatoo;
  const DB = window.CutatooDB;

  const DEFAULTS = {
    theme: "system",          // light | dark | system
    reduceMotion: false,
    showMinimap: true,
    defaultFormat: "png",     // png | jpeg | webp
    defaultQuality: 90,
    defaultCanvasPreset: "square",
    confirmDelete: true,
    binRetentionDays: 14,
    thumbnailQuality: "medium", // low | medium | high
  };

  let current = Object.assign({}, DEFAULTS);
  let mediaListenerAttached = false;

  function get() { return current; }

  function applyTheme() {
    let effective = current.theme;
    if (effective === "system") {
      effective = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    document.documentElement.setAttribute("data-theme", effective);

    if (current.theme === "system" && !mediaListenerAttached) {
      mediaListenerAttached = true;
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (current.theme === "system") applyTheme();
      });
    }
  }

  function applyReduceMotion() {
    document.documentElement.setAttribute("data-reduce-motion", current.reduceMotion ? "true" : "false");
  }

  async function save() {
    await DB.setMeta("settings", current);
  }

  async function update(patch) {
    current = Object.assign({}, current, patch);
    applyTheme();
    applyReduceMotion();
    await save();
  }

  async function load() {
    const saved = await DB.getMeta("settings");
    if (saved) current = Object.assign({}, DEFAULTS, saved);
    applyTheme();
    applyReduceMotion();
  }

  function thumbnailQualityValue() {
    return { low: 0.55, medium: 0.75, high: 0.92 }[current.thumbnailQuality] || 0.75;
  }

  /* ---------------------------------------------------------
     Settings screen UI
  --------------------------------------------------------- */
  function segmented(id, options, activeValue) {
    return `<div class="segmented" id="${id}">${options.map((o) => `<button data-v="${o.v}" class="${o.v === activeValue ? "active" : ""}">${o.label}</button>`).join("")}</div>`;
  }

  function toggleRow(id, title, sub, checked) {
    return `
      <div class="menu-row">
        <div style="flex:1;">
          <div class="mr-title">${title}</div>
          ${sub ? `<div class="mr-sub">${sub}</div>` : ""}
        </div>
        <label style="position:relative;display:inline-block;width:42px;height:24px;flex-shrink:0;">
          <input type="checkbox" id="${id}" ${checked ? "checked" : ""} style="opacity:0;width:0;height:0;">
          <span class="toggle-track"></span>
        </label>
      </div>`;
  }

  function render() {
    const body = S.$("#settingsBody");
    body.innerHTML = `
      <div class="section-title" style="margin-top:0;">Appearance</div>
      <div class="menu-list" style="margin-bottom:20px;">
        <div class="menu-row"><div style="flex:1;"><div class="mr-title">Theme</div></div>${segmented("setTheme", [{ v: "light", label: "Light" }, { v: "dark", label: "Dark" }, { v: "system", label: "System" }], current.theme)}</div>
        ${toggleRow("setReduceMotion", "Reduce motion", "Turns off animations and transitions", current.reduceMotion)}
        ${toggleRow("setShowMinimap", "Zoom minimap", "Show position indicator when zoomed in", current.showMinimap)}
      </div>

      <div class="section-title">Editing defaults</div>
      <div class="menu-list" style="margin-bottom:20px;">
        <div class="menu-row"><div style="flex:1;"><div class="mr-title">Export format</div></div>${segmented("setFormat", [{ v: "png", label: "PNG" }, { v: "jpeg", label: "JPEG" }, { v: "webp", label: "WEBP" }], current.defaultFormat)}</div>
        <div class="menu-row"><div style="flex:1;"><div class="mr-title">Thumbnail quality</div><div class="mr-sub">Affects storage size per project</div></div>${segmented("setThumbQ", [{ v: "low", label: "Low" }, { v: "medium", label: "Med" }, { v: "high", label: "High" }], current.thumbnailQuality)}</div>
      </div>

      <div class="section-title">Projects</div>
      <div class="menu-list" style="margin-bottom:20px;">
        ${toggleRow("setConfirmDelete", "Confirm before deleting", "Ask before moving a project to Bin", current.confirmDelete)}
        <div class="menu-row"><div style="flex:1;"><div class="mr-title">Bin retention</div><div class="mr-sub">How long deleted items are kept</div></div>${segmented("setBinDays", [{ v: "7", label: "7d" }, { v: "14", label: "14d" }, { v: "30", label: "30d" }], String(current.binRetentionDays))}</div>
      </div>

      <div class="section-title">Data</div>
      <div class="menu-list" style="margin-bottom:20px;">
        <button class="menu-row" id="setBackupAllBtn" style="width:100%;border:none;background:none;text-align:left;cursor:pointer;">
          <div style="flex:1;"><div class="mr-title">Back up all projects</div><div class="mr-sub">Download every project as .cutatoo files (.zip)</div></div>
        </button>
        <button class="menu-row" id="setClearDataBtn" style="width:100%;border:none;background:none;text-align:left;cursor:pointer;">
          <div style="flex:1;"><div class="mr-title" style="color:var(--danger);">Erase all local data</div><div class="mr-sub">Deletes every project on this device</div></div>
        </button>
      </div>

      <div class="section-title">Account &amp; Sync</div>
      <div class="menu-list" style="margin-bottom:20px;">
        <div class="menu-row" style="opacity:0.55;"><div style="flex:1;"><div class="mr-title">Cloud sync</div><div class="mr-sub">Coming soon</div></div></div>
      </div>

      <div class="section-title">Advanced</div>
      <div class="menu-list">
        <div class="menu-row" style="opacity:0.55;"><div style="flex:1;"><div class="mr-title">Keyboard shortcuts</div><div class="mr-sub">Coming soon</div></div></div>
        <button class="menu-row" id="setResetBannerBtn" style="width:100%;border:none;background:none;text-align:left;cursor:pointer;">
          <div style="flex:1;"><div class="mr-title">Reset dismissed banners</div><div class="mr-sub">Re-show the install prompt</div></div>
        </button>
      </div>
    `;

    S.$all("#setTheme button", body).forEach((b) => b.addEventListener("click", () => { update({ theme: b.dataset.v }); render(); }));
    S.$all("#setFormat button", body).forEach((b) => b.addEventListener("click", () => { update({ defaultFormat: b.dataset.v }); render(); }));
    S.$all("#setThumbQ button", body).forEach((b) => b.addEventListener("click", () => { update({ thumbnailQuality: b.dataset.v }); render(); }));
    S.$all("#setBinDays button", body).forEach((b) => b.addEventListener("click", () => { update({ binRetentionDays: parseInt(b.dataset.v, 10) }); render(); }));

    S.$("#setReduceMotion", body).addEventListener("change", (e) => update({ reduceMotion: e.target.checked }));
    S.$("#setShowMinimap", body).addEventListener("change", (e) => update({ showMinimap: e.target.checked }));
    S.$("#setConfirmDelete", body).addEventListener("change", (e) => update({ confirmDelete: e.target.checked }));

    S.$("#setBackupAllBtn", body).addEventListener("click", backupAll);
    S.$("#setClearDataBtn", body).addEventListener("click", eraseAllData);
    S.$("#setResetBannerBtn", body).addEventListener("click", () => {
      localStorage.removeItem("cutatoo_install_dismissed");
      S.showConfirm("Done", "Install banner will show again next time it's available.", "OK");
    });
  }

  async function backupAll() {
    const projects = S.getState().projects.filter((p) => !p.deletedAt);
    if (!projects.length) { await S.showConfirm("Nothing to back up", "You don't have any projects yet.", "OK"); return; }
    try {
      const zip = new JSZip();
      for (const p of projects) {
        const blob = await window.CutatooFileFormat.buildCutatooBlob(p);
        zip.file((p.name || "project").replace(/[^\w\- ]/g, "") + ".cutatoo", blob);
      }
      const out = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(out);
      const a = document.createElement("a");
      a.href = url; a.download = "cutatoo-backup.zip";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      await S.showConfirm("Backup failed", "Something went wrong while creating the backup. Please try again.", "OK");
    }
  }

  async function eraseAllData() {
    const ok = await S.showConfirm("Erase everything?", "This permanently deletes every project, folder, and setting on this device. This can't be undone.", "Erase everything");
    if (!ok) return;
    const all = await DB.getAllProjects();
    for (const p of all) await DB.deleteProject(p.id);
    const folders = await DB.getAllFolders();
    for (const f of folders) await DB.deleteFolder(f.id);
    await S.refreshProjectsCache();
    close();
    S.goToPage("home");
  }

  function open() {
    render();
    S.$("#settingsPage").hidden = false;
  }
  function close() {
    S.$("#settingsPage").hidden = true;
  }

  function init() {
    S.$("#menuSettingsBtn").addEventListener("click", open);
    S.$("#settingsBackBtn").addEventListener("click", close);
  }

  load();
  document.addEventListener("DOMContentLoaded", init);

  return { get, update, thumbnailQualityValue, open, close };
})();
