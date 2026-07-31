/* ===========================================================
   SNAPKIT — Rotate & Flip tool
=========================================================== */
(function () {
  "use strict";
  const S = window.Snapkit;

  let image = null;
  let rotation90 = 0;   // 0, 90, 180, 270
  let fineAngle = 0;    // -45..45
  let flipH = false, flipV = false;
  let resultCanvas = null;

  function previewTransform() {
    const total = rotation90 + fineAngle;
    return `rotate(${total}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`;
  }

  function render() {
    const body = S.$("#rotateBody");
    body.innerHTML = `
      <div class="card">
        <div class="section-title">Rotate 90°</div>
        <div class="btn-row" style="margin-top:0;">
          <button class="btn btn-ghost" id="rotLeftBtn" ${image ? "" : "disabled"}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M9 4.5A8 8 0 1 0 17 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M9 1.5v6h-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Left
          </button>
          <button class="btn btn-ghost" id="rotRightBtn" ${image ? "" : "disabled"}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M15 4.5A8 8 0 1 1 7 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M15 1.5v6h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Right
          </button>
        </div>
      </div>

      <div class="card">
        <div class="section-title">Flip</div>
        <div class="btn-row" style="margin-top:0;">
          <button class="btn ${flipH ? "btn-primary" : "btn-ghost"}" id="flipHBtn" ${image ? "" : "disabled"}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 3v18M6 7l-3 5 3 5M18 7l3 5-3 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Horizontal
          </button>
          <button class="btn ${flipV ? "btn-primary" : "btn-ghost"}" id="flipVBtn" ${image ? "" : "disabled"}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style="transform:rotate(90deg)"><path d="M12 3v18M6 7l-3 5 3 5M18 7l3 5-3 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Vertical
          </button>
        </div>
      </div>

      <div class="card">
        <div class="field-row">
          <span class="field-label">Straighten</span>
          <span class="field-value" id="fineAngleVal">${fineAngle}°</span>
        </div>
        <input type="range" id="fineAngleRange" min="-45" max="45" value="${fineAngle}" ${image ? "" : "disabled"}>
      </div>

      <div class="card">
        <div class="section-title">Preview</div>
        <div class="stage" style="min-height:200px;">
          ${image ? `<img id="rotatePreviewImg" src="${image.src}" style="transform:${previewTransform()};transition:transform .1s ease;">` : `<div class="empty-note">Upload an image to rotate</div>`}
        </div>
        <button class="btn btn-primary" id="rotateApplyBtn" ${image ? "" : "disabled"}>Apply</button>
      </div>

      <div id="rotateResultWrap"></div>
    `;

    const leftBtn = S.$("#rotLeftBtn", body);
    if (leftBtn) leftBtn.addEventListener("click", () => { rotation90 = (rotation90 - 90 + 360) % 360; updatePreview(); });
    const rightBtn = S.$("#rotRightBtn", body);
    if (rightBtn) rightBtn.addEventListener("click", () => { rotation90 = (rotation90 + 90) % 360; updatePreview(); });
    const fH = S.$("#flipHBtn", body);
    if (fH) fH.addEventListener("click", () => { flipH = !flipH; render(); });
    const fV = S.$("#flipVBtn", body);
    if (fV) fV.addEventListener("click", () => { flipV = !flipV; render(); });
    const fine = S.$("#fineAngleRange", body);
    if (fine) fine.addEventListener("input", () => {
      fineAngle = parseInt(fine.value, 10);
      S.$("#fineAngleVal", body).textContent = fineAngle + "°";
      updatePreview();
    });

    const applyBtn = S.$("#rotateApplyBtn", body);
    if (applyBtn) applyBtn.addEventListener("click", doApply);
  }

  function updatePreview() {
    const img = S.$("#rotatePreviewImg");
    if (img) img.style.transform = previewTransform();
    const label = S.$("#fineAngleVal");
    if (label) label.textContent = fineAngle + "°";
  }

  function doApply() {
    if (!image) return;
    const iw = image.naturalWidth, ih = image.naturalHeight;
    const totalDeg = rotation90 + fineAngle;
    const rad = (totalDeg * Math.PI) / 180;
    const newW = Math.abs(iw * Math.cos(rad)) + Math.abs(ih * Math.sin(rad));
    const newH = Math.abs(iw * Math.sin(rad)) + Math.abs(ih * Math.cos(rad));
    resultCanvas = S.makeCanvas(newW, newH);
    const ctx = resultCanvas.getContext("2d");
    ctx.translate(newW / 2, newH / 2);
    ctx.rotate(rad);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(image, -iw / 2, -ih / 2);
    renderResult();
  }

  function renderResult() {
    const wrap = S.$("#rotateResultWrap");
    wrap.innerHTML = `
      <div class="card">
        <div class="section-title">Result</div>
        <div class="stage"><img src="${resultCanvas.toDataURL("image/png")}"></div>
        <button class="btn btn-accent" id="rotateDownloadBtn" style="margin-top:14px;">Download</button>
      </div>
    `;
    S.$("#rotateDownloadBtn", wrap).addEventListener("click", () => {
      S.openDownloadModal([{ label: "Rotated image", getCanvas: () => resultCanvas }]);
    });
  }

  S.registerTool("rotate", {
    onImageChange(img) {
      image = img; rotation90 = 0; fineAngle = 0; flipH = false; flipV = false; resultCanvas = null;
      render();
    },
    onActivate(img) { image = img; render(); },
  });
})();
