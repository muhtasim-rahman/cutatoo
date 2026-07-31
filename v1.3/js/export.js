/* ===========================================================
   CUTATOO — export.js
   Share & Export bottom sheet + animated export progress.
   Split (grid) lives here as an export mode rather than a
   canvas tool, since it produces multiple images from one.
=========================================================== */
window.CutatooExport = (function () {
  "use strict";
  const S = window.Cutatoo;

  const SPLIT_PRESETS = [
    { id: "1x2", rows: 1, cols: 2, label: "1×2" },
    { id: "2x1", rows: 2, cols: 1, label: "2×1" },
    { id: "2x2", rows: 2, cols: 2, label: "2×2" },
    { id: "1x3", rows: 1, cols: 3, label: "1×3" },
    { id: "3x1", rows: 3, cols: 1, label: "3×1" },
    { id: "3x3", rows: 3, cols: 3, label: "3×3" },
  ];

  function mimeFor(fmt) { return fmt === "jpeg" ? "image/jpeg" : fmt === "webp" ? "image/webp" : "image/png"; }
  function extFor(fmt) { return fmt === "jpeg" ? "jpg" : fmt === "webp" ? "webp" : "png"; }

  function scaleCanvas(src, scale) {
    if (scale === 1) return src;
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(src.width * scale));
    c.height = Math.max(1, Math.round(src.height * scale));
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  function estimateBytes(dataUrl) {
    const base64 = dataUrl.split(",")[1] || "";
    return Math.round((base64.length * 3) / 4);
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  async function withProgress(steps) {
    S.openSheet("#exportProgressOverlay");
    const fill = S.$("#exportProgressFill");
    const label = S.$("#exportProgressLabel");
    const sub = S.$("#exportProgressSub");
    fill.style.width = "0%";
    const totalWeight = steps.reduce((a, s) => a + s.weight, 0);
    let cumulative = 0;
    for (const step of steps) {
      label.textContent = step.label;
      sub.textContent = step.sub || "This only takes a moment";
      cumulative += step.weight;
      const target = Math.round((cumulative / totalWeight) * 100);
      await sleep(60);
      fill.style.width = target + "%";
      if (step.run) await step.run();
      await sleep(180);
    }
    await sleep(220);
    S.closeSheet("#exportProgressOverlay");
  }

  /* ---------------------------------------------------------
     Share sheet (opened from the editor's share icon)
  --------------------------------------------------------- */
  function openShareSheet(ctx) {
    let mode = "image"; // 'image' | 'split'
    const settings = window.CutatooSettings ? window.CutatooSettings.get() : {};
    let format = settings.defaultFormat || "png";
    let quality = settings.defaultQuality || 90;
    let scale = 100;
    let splitPresetId = "2x2";

    function render() {
      const body = S.$("#shareBody");
      body.innerHTML = `
        <div class="segmented" id="expModeSeg" style="margin-bottom:14px;">
          <button data-m="image" class="${mode === "image" ? "active" : ""}">Image</button>
          <button data-m="split" class="${mode === "split" ? "active" : ""}">Split grid</button>
        </div>

        ${mode === "split" ? `
        <div class="chip-grid" id="expSplitGrid" style="margin-bottom:14px;">
          ${SPLIT_PRESETS.map((p) => `<button class="chip ${splitPresetId === p.id ? "selected" : ""}" data-id="${p.id}"><span>${p.label}</span></button>`).join("")}
        </div>` : ""}

        <div class="section-title" style="margin-top:0;">Format</div>
        <div class="segmented" id="expFormatSeg">
          <button data-fmt="png" class="${format === "png" ? "active" : ""}">PNG</button>
          <button data-fmt="jpeg" class="${format === "jpeg" ? "active" : ""}">JPEG</button>
          <button data-fmt="webp" class="${format === "webp" ? "active" : ""}">WEBP</button>
        </div>

        ${format !== "png" ? `
        <div style="margin-top:14px;">
          <div class="field-row"><span class="field-label">Quality</span><span class="field-value" id="expQualityVal">${quality}%</span></div>
          <input type="range" id="expQuality" min="10" max="100" value="${quality}">
        </div>` : ""}

        <div style="margin-top:14px;">
          <div class="field-row"><span class="field-label">Resolution</span><span class="field-value" id="expScaleVal">${scale}%</span></div>
          <input type="range" id="expScale" min="10" max="100" value="${scale}">
        </div>

        <div class="dl-estimate" id="expEstimate"></div>

        <div style="margin-top:16px; display:flex; flex-direction:column; gap:8px;">
          <button class="btn btn-primary" id="expDownloadBtn">${mode === "split" ? "Download all (.zip)" : "Download image"}</button>
          ${mode === "image" ? `<button class="btn btn-ghost" id="expShareBtn">Share…</button>` : ""}
          <button class="btn btn-ghost" id="expCutatooBtn">Export as .cutatoo project</button>
        </div>
      `;

      S.$all("#expModeSeg button", body).forEach((b) => b.addEventListener("click", () => { mode = b.dataset.m; render(); }));
      const splitGrid = S.$("#expSplitGrid", body);
      if (splitGrid) S.$all(".chip", splitGrid).forEach((c) => c.addEventListener("click", () => { splitPresetId = c.dataset.id; render(); }));
      S.$all("#expFormatSeg button", body).forEach((b) => b.addEventListener("click", () => { format = b.dataset.fmt; render(); }));
      const qSlider = S.$("#expQuality", body);
      if (qSlider) qSlider.addEventListener("input", () => { quality = parseInt(qSlider.value, 10); S.$("#expQualityVal", body).textContent = quality + "%"; updateEstimate(); });
      S.$("#expScale", body).addEventListener("input", (e) => { scale = parseInt(e.target.value, 10); S.$("#expScaleVal", body).textContent = scale + "%"; updateEstimate(); });

      updateEstimate();

      S.$("#expDownloadBtn", body).addEventListener("click", () => (mode === "split" ? doSplitExport() : doImageExport()));
      const shareBtn = S.$("#expShareBtn", body);
      if (shareBtn) shareBtn.addEventListener("click", doNativeShare);
      S.$("#expCutatooBtn", body).addEventListener("click", doCutatooExport);
    }

    function updateEstimate() {
      const finalCanvas = ctx.getFinalCanvas();
      const scaled = scaleCanvas(finalCanvas, scale / 100);
      const dataUrl = scaled.toDataURL(mimeFor(format), format === "png" ? undefined : quality / 100);
      const bytes = estimateBytes(dataUrl);
      const el = S.$("#expEstimate");
      if (el) el.textContent = scaled.width + "×" + scaled.height + "px · ~" + S.formatBytes(bytes);
    }

    async function doImageExport() {
      const finalCanvas = ctx.getFinalCanvas();
      let dataUrl;
      await withProgress([
        { label: "Rendering edits…", weight: 1 },
        { label: "Encoding image…", weight: 2, run: async () => {
            const scaled = scaleCanvas(finalCanvas, scale / 100);
            dataUrl = scaled.toDataURL(mimeFor(format), format === "png" ? undefined : quality / 100);
          } },
        { label: "Finalizing…", weight: 1, run: async () => {
            downloadDataUrl(dataUrl, (ctx.project.name || "cutatoo") + "-export." + extFor(format));
          } },
      ]);
    }

    async function doSplitExport() {
      try {
        const finalCanvas = ctx.getFinalCanvas();
        const preset = SPLIT_PRESETS.find((p) => p.id === splitPresetId);
        const cellW = finalCanvas.width / preset.cols, cellH = finalCanvas.height / preset.rows;
        let pieces = [];
        await withProgress([
          { label: "Slicing image…", weight: 2, run: async () => {
              for (let r = 0; r < preset.rows; r++) {
                for (let c = 0; c < preset.cols; c++) {
                  const canvas = document.createElement("canvas");
                  canvas.width = cellW; canvas.height = cellH;
                  canvas.getContext("2d").drawImage(finalCanvas, c * cellW, r * cellH, cellW, cellH, 0, 0, cellW, cellH);
                  pieces.push(scaleCanvas(canvas, scale / 100));
                }
              }
            } },
          { label: "Zipping pieces…", weight: 3, run: async () => {
              const zip = new JSZip();
              pieces.forEach((canvas, i) => {
                const dataUrl = canvas.toDataURL(mimeFor(format), format === "png" ? undefined : quality / 100);
                zip.file((ctx.project.name || "cutatoo") + "-" + (i + 1) + "." + extFor(format), dataUrl.split(",")[1], { base64: true });
              });
              const blob = await zip.generateAsync({ type: "blob" });
              const url = URL.createObjectURL(blob);
              downloadDataUrl(url, (ctx.project.name || "cutatoo") + "-split.zip");
              setTimeout(() => URL.revokeObjectURL(url), 4000);
            } },
        ]);
      } catch (e) {
        S.closeSheet("#exportProgressOverlay");
        await S.showConfirm("Export failed", "Something went wrong while zipping the pieces. Please try again.", "OK");
      }
    }

    async function doNativeShare() {
      const finalCanvas = ctx.getFinalCanvas();
      const scaled = scaleCanvas(finalCanvas, scale / 100);
      const dataUrl = scaled.toDataURL(mimeFor(format), format === "png" ? undefined : quality / 100);
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], (ctx.project.name || "cutatoo") + "." + extFor(format), { type: mimeFor(format) });
      try {
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: ctx.project.name });
        } else {
          downloadDataUrl(dataUrl, file.name);
        }
      } catch (e) { /* user cancelled share — ignore */ }
    }

    async function doCutatooExport() {
      try {
        await window.CutatooEditor.saveProject();
        await window.CutatooFileFormat.exportCutatoo(ctx.project);
      } catch (e) {
        await S.showConfirm("Export failed", "Something went wrong while creating the project file. Please try again.", "OK");
      }
    }

    render();
    S.openSheet("#shareOverlay");
  }

  return { openShareSheet };
})();
