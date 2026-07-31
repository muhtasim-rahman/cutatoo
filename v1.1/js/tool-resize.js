/* ===========================================================
   SNAPKIT — Resize tool
=========================================================== */
(function () {
  "use strict";
  const S = window.Snapkit;

  let image = null;
  let lockAspect = true;
  let targetW = 0, targetH = 0;
  let resultCanvas = null;

  const PERCENT_PRESETS = [100, 75, 50, 25];

  function render() {
    const body = S.$("#resizeBody");
    body.innerHTML = `
      <div class="card">
        <div class="section-title">Dimensions</div>
        <div class="dim-pair">
          <input type="number" id="resizeW" min="1" value="${targetW}" ${image ? "" : "disabled"}>
          <button class="icon-btn subtle" id="lockBtn" title="${lockAspect ? "Unlock aspect ratio" : "Lock aspect ratio"}">
            ${lockAspect
              ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="5" y="10.5" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="1.6"/></svg>`
              : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="5" y="10.5" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 7.5-2" stroke="currentColor" stroke-width="1.6"/></svg>`}
          </button>
          <input type="number" id="resizeH" min="1" value="${targetH}" ${image ? "" : "disabled"}>
        </div>
        <div class="hint" style="margin-top:8px;">Width × Height in pixels${lockAspect ? " · locked to original ratio" : ""}</div>
      </div>

      <div class="card">
        <div class="section-title">Quick scale</div>
        <div class="segmented" id="resizePercents">
          ${PERCENT_PRESETS.map(p => `<button data-p="${p}">${p}%</button>`).join("")}
        </div>
      </div>

      <div class="card">
        <div class="section-title">Preview</div>
        <div class="stage">${image ? `<img src="${image.src}">` : `<div class="empty-note">Upload an image to resize</div>`}</div>
        <button class="btn btn-primary" id="resizeApplyBtn" ${image ? "" : "disabled"}>Apply resize</button>
      </div>

      <div id="resizeResultWrap"></div>
    `;

    const wInput = S.$("#resizeW", body), hInput = S.$("#resizeH", body);
    if (wInput) wInput.addEventListener("input", () => {
      targetW = parseInt(wInput.value, 10) || 0;
      if (lockAspect && image) {
        targetH = Math.round((targetW * image.naturalHeight) / image.naturalWidth);
        hInput.value = targetH;
      }
    });
    if (hInput) hInput.addEventListener("input", () => {
      targetH = parseInt(hInput.value, 10) || 0;
      if (lockAspect && image) {
        targetW = Math.round((targetH * image.naturalWidth) / image.naturalHeight);
        wInput.value = targetW;
      }
    });

    const lockBtn = S.$("#lockBtn", body);
    if (lockBtn) lockBtn.addEventListener("click", () => { lockAspect = !lockAspect; render(); });

    S.$all("#resizePercents button", body).forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!image) return;
        const p = parseInt(btn.dataset.p, 10) / 100;
        targetW = Math.round(image.naturalWidth * p);
        targetH = Math.round(image.naturalHeight * p);
        render();
      });
    });

    const applyBtn = S.$("#resizeApplyBtn", body);
    if (applyBtn) applyBtn.addEventListener("click", doResize);
  }

  function doResize() {
    if (!image || !targetW || !targetH) return;
    resultCanvas = S.makeCanvas(targetW, targetH);
    const ctx = resultCanvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, targetW, targetH);
    renderResult();
  }

  function renderResult() {
    const wrap = S.$("#resizeResultWrap");
    wrap.innerHTML = `
      <div class="card">
        <div class="section-title">Result — ${targetW} × ${targetH}px</div>
        <div class="stage"><img src="${resultCanvas.toDataURL("image/png")}"></div>
        <button class="btn btn-accent" id="resizeDownloadBtn" style="margin-top:14px;">Download</button>
      </div>
    `;
    S.$("#resizeDownloadBtn", wrap).addEventListener("click", () => {
      S.openDownloadModal([{ label: "Resized image", getCanvas: () => resultCanvas }], { allowScale: false });
    });
  }

  S.registerTool("resize", {
    onImageChange(img) {
      image = img;
      targetW = img.naturalWidth;
      targetH = img.naturalHeight;
      resultCanvas = null;
      render();
    },
    onActivate(img) { image = img; render(); },
  });
})();
