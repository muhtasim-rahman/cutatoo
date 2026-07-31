/* ===========================================================
   SNAPKIT — Export tool
   Quick format/quality/resolution export of the original upload.
=========================================================== */
(function () {
  "use strict";
  const S = window.Snapkit;

  let image = null;
  let format = "png";
  let quality = 90;
  let scale = 100;

  function render() {
    const body = S.$("#exportBody");
    body.innerHTML = `
      <div class="card">
        <div class="section-title">Preview</div>
        <div class="stage">${image ? `<img id="exportPreviewImg" src="${image.src}">` : `<div class="empty-note">Upload an image to export</div>`}</div>
      </div>

      <div class="card">
        <div class="section-title">Format</div>
        <div class="segmented" id="exportFormatSeg">
          <button data-fmt="png" class="${format === "png" ? "active" : ""}">PNG</button>
          <button data-fmt="jpeg" class="${format === "jpeg" ? "active" : ""}">JPEG</button>
          <button data-fmt="webp" class="${format === "webp" ? "active" : ""}">WEBP</button>
        </div>
      </div>

      ${format !== "png" ? `
      <div class="card">
        <div class="field-row"><span class="field-label">Quality</span><span class="field-value" id="exportQualityVal">${quality}%</span></div>
        <input type="range" id="exportQuality" min="10" max="100" value="${quality}" ${image ? "" : "disabled"}>
      </div>` : ""}

      <div class="card">
        <div class="field-row"><span class="field-label">Scale</span><span class="field-value" id="exportScaleVal">${scale}%</span></div>
        <input type="range" id="exportScale" min="10" max="100" value="${scale}" ${image ? "" : "disabled"}>
        <div class="hint" id="exportDimHint" style="margin-top:8px;"></div>
      </div>

      <div class="card">
        <div class="dl-estimate" id="exportEstimate" style="text-align:left;"></div>
        <button class="btn btn-primary" id="exportDownloadBtn" style="margin-top:10px;" ${image ? "" : "disabled"}>Download</button>
      </div>
    `;

    S.$all("#exportFormatSeg button", body).forEach((b) => b.addEventListener("click", () => { format = b.dataset.fmt; render(); }));

    const qSlider = S.$("#exportQuality", body);
    if (qSlider) qSlider.addEventListener("input", () => { quality = parseInt(qSlider.value, 10); S.$("#exportQualityVal", body).textContent = quality + "%"; updateEstimate(); });

    const sSlider = S.$("#exportScale", body);
    if (sSlider) sSlider.addEventListener("input", () => { scale = parseInt(sSlider.value, 10); S.$("#exportScaleVal", body).textContent = scale + "%"; updateEstimate(); });

    updateEstimate();

    const downloadBtn = S.$("#exportDownloadBtn", body);
    if (downloadBtn) downloadBtn.addEventListener("click", doDownload);
  }

  function buildCanvas() {
    const c = S.canvasFromImage(image);
    return S.scaleCanvas(c, scale / 100);
  }

  function updateEstimate() {
    if (!image) return;
    const c = buildCanvas();
    const dataUrl = S.exportCanvas(c, format, quality / 100);
    const bytes = S.estimateDataUrlBytes(dataUrl);
    const est = S.$("#exportEstimate");
    if (est) est.textContent = c.width + " × " + c.height + "px · ~" + S.formatBytes(bytes);
    const hint = S.$("#exportDimHint");
    if (hint) hint.textContent = c.width + " × " + c.height + " px";
  }

  function doDownload() {
    if (!image) return;
    const c = buildCanvas();
    const dataUrl = S.exportCanvas(c, format, quality / 100);
    S.downloadDataUrl(dataUrl, S.getState().fileBaseName + "-export." + S.extFor(format));
  }

  S.registerTool("export", {
    onImageChange(img) { image = img; format = "png"; quality = 90; scale = 100; render(); },
    onActivate(img) { image = img; render(); },
  });
})();
