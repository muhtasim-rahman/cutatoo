/* ===========================================================
   SNAPKIT — Split tool
=========================================================== */
(function () {
  "use strict";
  const S = window.Snapkit;

  const PRESETS = [
    { id: "1x2", rows: 1, cols: 2, label: "1×2" },
    { id: "2x1", rows: 2, cols: 1, label: "2×1" },
    { id: "2x2", rows: 2, cols: 2, label: "2×2" },
    { id: "1x3", rows: 1, cols: 3, label: "1×3" },
    { id: "3x1", rows: 3, cols: 1, label: "3×1" },
    { id: "2x3", rows: 2, cols: 3, label: "2×3" },
    { id: "3x2", rows: 3, cols: 2, label: "3×2" },
    { id: "3x3", rows: 3, cols: 3, label: "3×3" },
  ];

  let image = null;
  let rows = 2, cols = 2;
  let selectedPresetId = "2x2";
  let pieces = []; // canvases

  function presetSVG(rows, cols) {
    const W = 40, H = 40;
    let lines = "";
    for (let c = 1; c < cols; c++) {
      const x = (W / cols) * c;
      lines += `<line x1="${x}" y1="2" x2="${x}" y2="${H - 2}" stroke="currentColor" stroke-width="1.4"/>`;
    }
    for (let r = 1; r < rows; r++) {
      const y = (H / rows) * r;
      lines += `<line x1="2" y1="${y}" x2="${W - 2}" y2="${y}" stroke="currentColor" stroke-width="1.4"/>`;
    }
    return `<svg width="26" height="26" viewBox="0 0 ${W} ${H}" fill="none"><rect x="2" y="2" width="${W-4}" height="${H-4}" rx="4" stroke="currentColor" stroke-width="1.4"/>${lines}</svg>`;
  }

  function render() {
    const body = S.$("#splitBody");
    body.innerHTML = `
      <div class="card">
        <div class="section-title">Grid layout</div>
        <div class="chip-grid" id="splitPresets">
          ${PRESETS.map(p => `
            <button class="chip ${p.id === selectedPresetId ? "selected" : ""}" data-id="${p.id}">
              ${presetSVG(p.rows, p.cols)}
              <span>${p.label}</span>
            </button>
          `).join("")}
          <button class="chip ${selectedPresetId === "custom" ? "selected" : ""}" data-id="custom">
            ${presetSVG(rows, cols)}
            <span>Custom</span>
          </button>
        </div>

        ${selectedPresetId === "custom" ? `
        <div class="two-col" style="margin-top:12px;">
          <div>
            <div class="field-row"><span class="field-label">Rows</span><span class="field-value" id="rowsVal">${rows}</span></div>
            <input type="range" id="rowsRange" min="1" max="6" value="${rows}">
          </div>
          <div>
            <div class="field-row"><span class="field-label">Columns</span><span class="field-value" id="colsVal">${cols}</span></div>
            <input type="range" id="colsRange" min="1" max="6" value="${cols}">
          </div>
        </div>` : ""}
      </div>

      <div class="card">
        <div class="section-title">Preview</div>
        <div class="stage" id="splitStage">
          ${image ? `<img id="splitPreviewImg" src="${image.src}"><div id="splitGuides" style="position:absolute;inset:0;pointer-events:none;"></div>` : `<div class="empty-note">Upload an image to preview cuts</div>`}
        </div>
        <button class="btn btn-primary" id="splitCutBtn" ${image ? "" : "disabled"}>Split image</button>
      </div>

      <div id="splitResultWrap"></div>
    `;

    S.$all("#splitPresets .chip", body).forEach((chip) => {
      chip.addEventListener("click", () => {
        selectedPresetId = chip.dataset.id;
        if (selectedPresetId !== "custom") {
          const p = PRESETS.find((x) => x.id === selectedPresetId);
          rows = p.rows; cols = p.cols;
        }
        render();
      });
    });

    const rowsRange = S.$("#rowsRange", body);
    const colsRange = S.$("#colsRange", body);
    if (rowsRange) rowsRange.addEventListener("input", () => {
      rows = parseInt(rowsRange.value, 10);
      S.$("#rowsVal", body).textContent = rows;
      drawGuides();
    });
    if (colsRange) colsRange.addEventListener("input", () => {
      cols = parseInt(colsRange.value, 10);
      S.$("#colsVal", body).textContent = cols;
      drawGuides();
    });

    drawGuides();

    const cutBtn = S.$("#splitCutBtn", body);
    if (cutBtn) cutBtn.addEventListener("click", doSplit);
  }

  function drawGuides() {
    const guides = S.$("#splitGuides");
    if (!guides) return;
    guides.innerHTML = "";
    for (let c = 1; c < cols; c++) {
      const line = document.createElement("div");
      line.style.cssText = `position:absolute;left:${(100 * c) / cols}%;top:0;bottom:0;width:2px;background:repeating-linear-gradient(to bottom, var(--primary) 0 6px, transparent 6px 11px);`;
      guides.appendChild(line);
    }
    for (let r = 1; r < rows; r++) {
      const line = document.createElement("div");
      line.style.cssText = `position:absolute;top:${(100 * r) / rows}%;left:0;right:0;height:2px;background:repeating-linear-gradient(to right, var(--primary) 0 6px, transparent 6px 11px);`;
      guides.appendChild(line);
    }
  }

  function doSplit() {
    if (!image) return;
    const iw = image.naturalWidth, ih = image.naturalHeight;
    const cellW = iw / cols, cellH = ih / rows;
    pieces = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const canvas = S.makeCanvas(cellW, cellH);
        canvas.getContext("2d").drawImage(image, c * cellW, r * cellH, cellW, cellH, 0, 0, canvas.width, canvas.height);
        pieces.push(canvas);
      }
    }
    renderResults();
  }

  function renderResults() {
    const wrap = S.$("#splitResultWrap");
    wrap.innerHTML = `
      <div class="card">
        <div class="section-title">Result — ${pieces.length} pieces</div>
        <div class="result-grid" id="splitResultGrid" style="grid-template-columns: repeat(${cols}, 1fr);"></div>
        <button class="btn btn-accent" id="splitDownloadBtn" style="margin-top:14px;">Download</button>
      </div>
    `;
    const grid = S.$("#splitResultGrid", wrap);
    pieces.forEach((canvas, i) => {
      const tile = document.createElement("div");
      tile.className = "result-tile";
      tile.innerHTML = `<img src="${canvas.toDataURL("image/png")}"><span class="tile-num">${i + 1}</span>`;
      grid.appendChild(tile);
    });
    S.$("#splitDownloadBtn", wrap).addEventListener("click", () => {
      const items = pieces.map((c, i) => ({ label: "Piece " + (i + 1), getCanvas: () => c }));
      S.openDownloadModal(items);
    });
  }

  S.registerTool("split", {
    onImageChange(img) { image = img; pieces = []; render(); },
    onActivate(img) { image = img; render(); },
  });
})();
