/* ===========================================================
   CUTATOO — page-create.js
=========================================================== */
(function () {
  "use strict";
  const S = window.Cutatoo;

  const PRESETS = [
    { id: "square", label: "Square", sub: "1080 × 1080", w: 1080, h: 1080 },
    { id: "story", label: "Story", sub: "1080 × 1920", w: 1080, h: 1920 },
    { id: "post", label: "Post", sub: "1080 × 1350", w: 1080, h: 1350 },
    { id: "wide", label: "Widescreen", sub: "1920 × 1080", w: 1920, h: 1080 },
  ];

  function shapeStyle(w, h) {
    const maxH = 60;
    const ratio = w / h;
    let boxW, boxH;
    if (ratio >= 1) { boxW = maxH * ratio; boxH = maxH; } else { boxW = maxH; boxH = maxH / ratio; }
    boxW = Math.min(boxW, 120); boxH = Math.min(boxH, 60);
    return `width:${boxW}px;height:${boxH}px;`;
  }

  function render() {
    const grid = S.$("#createPresetGrid");
    grid.innerHTML = PRESETS.map((p) => `
      <button class="preset-card" data-id="${p.id}">
        <div class="preset-shape" style="${shapeStyle(p.w, p.h)}"></div>
        <div class="pc-title">${p.label}</div>
        <div class="pc-sub">${p.sub}</div>
      </button>
    `).join("") + `
      <button class="preset-card" data-id="custom">
        <div class="preset-shape" style="width:70px;height:52px;"></div>
        <div class="pc-title">Custom size</div>
        <div class="pc-sub">Choose your own</div>
      </button>
    `;

    S.$all(".preset-card", grid).forEach((card) => {
      card.addEventListener("click", async () => {
        if (card.dataset.id === "custom") { openCustomSizePrompt(); return; }
        const p = PRESETS.find((x) => x.id === card.dataset.id);
        const project = await S.createBlankProject("Untitled " + p.label.toLowerCase(), p.w, p.h, "#FFFFFF");
        window.CutatooEditor.open(project.id);
      });
    });
  }

  function openCustomSizePrompt() {
    const overlay = document.getElementById("shareOverlay");
    const titleEl = overlay.querySelector(".sheet-title");
    if (titleEl) titleEl.textContent = "Custom size";
    const body = S.$("#shareBody");
    body.innerHTML = `
      <div class="dim-pair" style="margin-bottom:14px;">
        <input type="number" id="customW" min="16" value="1080">
        <span class="dim-x">×</span>
        <input type="number" id="customH" min="16" value="1080">
      </div>
      <button class="btn btn-primary" id="customCreateBtn">Create canvas</button>
    `;
    S.openSheet("#shareOverlay");
    S.$("#customCreateBtn", body).addEventListener("click", async () => {
      const w = parseInt(S.$("#customW", body).value, 10) || 1080;
      const h = parseInt(S.$("#customH", body).value, 10) || 1080;
      S.closeSheet("#shareOverlay");
      if (titleEl) titleEl.textContent = "Share & export";
      const project = await S.createBlankProject("Untitled custom", w, h, "#FFFFFF");
      window.CutatooEditor.open(project.id);
    });
  }

  function wireImport() {
    const card = S.$("#createImportCard");
    const input = S.$("#createFileInput");
    card.addEventListener("click", () => input.click());
    input.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const project = await S.createImportedProject(file);
      window.CutatooEditor.open(project.id);
    });
  }

  S.registerPage("create", { refresh: render });
  document.addEventListener("DOMContentLoaded", () => { render(); wireImport(); });
})();
