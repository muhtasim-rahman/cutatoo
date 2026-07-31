/* ===========================================================
   SNAPKIT — Filters tool
=========================================================== */
(function () {
  "use strict";
  const S = window.Snapkit;

  const DEFAULTS = { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, sepia: 0, blur: 0 };

  const PRESETS = [
    { id: "original", label: "Original", vals: { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, sepia: 0, blur: 0 } },
    { id: "bw", label: "B&W", vals: { brightness: 105, contrast: 110, saturate: 100, grayscale: 100, sepia: 0, blur: 0 } },
    { id: "vintage", label: "Vintage", vals: { brightness: 105, contrast: 92, saturate: 85, grayscale: 0, sepia: 35, blur: 0 } },
    { id: "cool", label: "Cool", vals: { brightness: 102, contrast: 105, saturate: 115, grayscale: 0, sepia: 0, blur: 0 } },
    { id: "warm", label: "Warm", vals: { brightness: 106, contrast: 100, saturate: 110, grayscale: 0, sepia: 22, blur: 0 } },
    { id: "vivid", label: "Vivid", vals: { brightness: 104, contrast: 118, saturate: 150, grayscale: 0, sepia: 0, blur: 0 } },
    { id: "mono-soft", label: "Soft Mono", vals: { brightness: 108, contrast: 95, saturate: 20, grayscale: 60, sepia: 0, blur: 0 } },
  ];

  const SLIDERS = [
    { key: "brightness", label: "Brightness", min: 50, max: 150, unit: "%" },
    { key: "contrast", label: "Contrast", min: 50, max: 150, unit: "%" },
    { key: "saturate", label: "Saturation", min: 0, max: 200, unit: "%" },
    { key: "grayscale", label: "Grayscale", min: 0, max: 100, unit: "%" },
    { key: "sepia", label: "Sepia", min: 0, max: 100, unit: "%" },
    { key: "blur", label: "Blur", min: 0, max: 10, unit: "px" },
  ];

  let image = null;
  let vals = Object.assign({}, DEFAULTS);
  let activePreset = "original";
  let resultCanvas = null;

  function cssFilterString(v) {
    return `brightness(${v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturate}%) grayscale(${v.grayscale}%) sepia(${v.sepia}%) blur(${v.blur}px)`;
  }

  function render() {
    const body = S.$("#filtersBody");
    body.innerHTML = `
      <div class="card">
        <div class="section-title">Presets</div>
        <div class="preset-strip" id="filterPresets">
          ${image ? PRESETS.map(p => `
            <button class="preset-thumb ${p.id === activePreset ? "selected" : ""}" data-id="${p.id}">
              <div class="swatch"><img src="${image.src}" style="filter:${cssFilterString(p.vals)}"></div>
              <span>${p.label}</span>
            </button>
          `).join("") : ""}
        </div>
      </div>

      <div class="card">
        <div class="section-title">Preview</div>
        <div class="stage">
          ${image ? `<img id="filterPreviewImg" src="${image.src}" style="filter:${cssFilterString(vals)};">` : `<div class="empty-note">Upload an image to apply filters</div>`}
        </div>
      </div>

      <div class="card">
        <div class="section-title">Adjust</div>
        ${SLIDERS.map(s => `
          <div class="slider-block">
            <div class="field-row">
              <span class="field-label">${s.label}</span>
              <span class="field-value" id="fv-${s.key}">${vals[s.key]}${s.unit}</span>
            </div>
            <input type="range" id="fs-${s.key}" min="${s.min}" max="${s.max}" value="${vals[s.key]}" ${image ? "" : "disabled"}>
          </div>
        `).join("")}
        <button class="btn btn-ghost" id="filterResetBtn" style="margin-top:6px;">Reset</button>
      </div>

      <div class="card">
        <button class="btn btn-primary" id="filterApplyBtn" ${image ? "" : "disabled"}>Apply filter</button>
      </div>

      <div id="filterResultWrap"></div>
    `;

    S.$all("#filterPresets .preset-thumb", body).forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = PRESETS.find((x) => x.id === btn.dataset.id);
        vals = Object.assign({}, p.vals);
        activePreset = p.id;
        render();
      });
    });

    SLIDERS.forEach((s) => {
      const slider = S.$("#fs-" + s.key, body);
      if (!slider) return;
      slider.addEventListener("input", () => {
        vals[s.key] = parseInt(slider.value, 10);
        activePreset = null;
        S.$("#fv-" + s.key, body).textContent = vals[s.key] + s.unit;
        const img = S.$("#filterPreviewImg", body);
        if (img) img.style.filter = cssFilterString(vals);
      });
    });

    const resetBtn = S.$("#filterResetBtn", body);
    if (resetBtn) resetBtn.addEventListener("click", () => { vals = Object.assign({}, DEFAULTS); activePreset = "original"; render(); });

    const applyBtn = S.$("#filterApplyBtn", body);
    if (applyBtn) applyBtn.addEventListener("click", doApply);
  }

  function doApply() {
    if (!image) return;
    resultCanvas = S.makeCanvas(image.naturalWidth, image.naturalHeight);
    const ctx = resultCanvas.getContext("2d");
    ctx.filter = cssFilterString(vals);
    ctx.drawImage(image, 0, 0);
    renderResult();
  }

  function renderResult() {
    const wrap = S.$("#filterResultWrap");
    wrap.innerHTML = `
      <div class="card">
        <div class="section-title">Result</div>
        <div class="stage"><img src="${resultCanvas.toDataURL("image/png")}"></div>
        <button class="btn btn-accent" id="filterDownloadBtn" style="margin-top:14px;">Download</button>
      </div>
    `;
    S.$("#filterDownloadBtn", wrap).addEventListener("click", () => {
      S.openDownloadModal([{ label: "Filtered image", getCanvas: () => resultCanvas }]);
    });
  }

  S.registerTool("filters", {
    onImageChange(img) { image = img; vals = Object.assign({}, DEFAULTS); activePreset = "original"; resultCanvas = null; render(); },
    onActivate(img) { image = img; render(); },
  });
})();
