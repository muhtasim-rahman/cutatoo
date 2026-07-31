/* ===========================================================
   CUTATOO — Filters tool (plugin)
=========================================================== */
(function () {
  "use strict";
  const P = window.CutatooPipeline;

  const DEFAULTS = { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, sepia: 0, blur: 0 };
  const PRESETS = [
    { id: "original", label: "Original", vals: { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, sepia: 0, blur: 0 } },
    { id: "bw", label: "B&W", vals: { brightness: 105, contrast: 110, saturate: 100, grayscale: 100, sepia: 0, blur: 0 } },
    { id: "vintage", label: "Vintage", vals: { brightness: 105, contrast: 92, saturate: 85, grayscale: 0, sepia: 35, blur: 0 } },
    { id: "cool", label: "Cool", vals: { brightness: 102, contrast: 105, saturate: 115, grayscale: 0, sepia: 0, blur: 0 } },
    { id: "warm", label: "Warm", vals: { brightness: 106, contrast: 100, saturate: 110, grayscale: 0, sepia: 22, blur: 0 } },
    { id: "vivid", label: "Vivid", vals: { brightness: 104, contrast: 118, saturate: 150, grayscale: 0, sepia: 0, blur: 0 } },
  ];
  const SLIDERS = [
    { key: "brightness", label: "Brightness", min: 50, max: 150, unit: "%" },
    { key: "contrast", label: "Contrast", min: 50, max: 150, unit: "%" },
    { key: "saturate", label: "Saturation", min: 0, max: 200, unit: "%" },
    { key: "grayscale", label: "Grayscale", min: 0, max: 100, unit: "%" },
    { key: "sepia", label: "Sepia", min: 0, max: 100, unit: "%" },
    { key: "blur", label: "Blur", min: 0, max: 10, unit: "px" },
  ];

  function cssFilterString(v) {
    return `brightness(${v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturate}%) grayscale(${v.grayscale}%) sepia(${v.sepia}%) blur(${v.blur}px)`;
  }

  P.registerTool("filters", {
    id: "filters",
    label: "Filters",
    icon: `<svg viewBox="0 0 24 24" fill="none"><path d="M5 4v16M12 4v16M19 4v16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="5" cy="9" r="2" fill="currentColor"/><circle cx="12" cy="15" r="2" fill="currentColor"/><circle cx="19" cy="7" r="2" fill="currentColor"/></svg>`,
    defaultParams() { return Object.assign({}, DEFAULTS); },
    renderPanel(host, params, api) {
      // Build ONE small thumbnail once, reused across all preset swatches —
      // encoding the full-res photo to JPEG 6x per paint() was the main
      // cause of the Filters panel feeling slow to open.
      const thumbSrc = (() => {
        const maxDim = 90;
        const scale = Math.min(1, maxDim / Math.max(api.sourceCanvas.width, api.sourceCanvas.height));
        const t = document.createElement("canvas");
        t.width = Math.max(1, api.sourceCanvas.width * scale);
        t.height = Math.max(1, api.sourceCanvas.height * scale);
        t.getContext("2d").drawImage(api.sourceCanvas, 0, 0, t.width, t.height);
        return t.toDataURL("image/jpeg", 0.7);
      })();

      function paint() {
        host.innerHTML = `
          <div class="preset-strip" id="fPresets">
            ${PRESETS.map((p) => `
              <button class="preset-thumb" data-id="${p.id}">
                <div class="swatch"><img src="${thumbSrc}" style="filter:${cssFilterString(p.vals)}"></div>
                <span>${p.label}</span>
              </button>`).join("")}
          </div>
          ${SLIDERS.map((s) => `
            <div class="slider-block">
              <div class="field-row"><span class="field-label">${s.label}</span><span class="field-value" id="fv-${s.key}">${params[s.key]}${s.unit}</span></div>
              <input type="range" id="fs-${s.key}" min="${s.min}" max="${s.max}" value="${params[s.key]}">
            </div>`).join("")}
        `;
        window.Cutatoo.$all(".preset-thumb", host).forEach((btn) => {
          btn.addEventListener("click", () => {
            const preset = PRESETS.find((p) => p.id === btn.dataset.id);
            params = Object.assign({}, preset.vals);
            api.onChange(params);
            paint();
          });
        });
        SLIDERS.forEach((s) => {
          const slider = window.Cutatoo.$("#fs-" + s.key, host);
          slider.addEventListener("input", () => {
            params[s.key] = parseInt(slider.value, 10);
            window.Cutatoo.$("#fv-" + s.key, host).textContent = params[s.key] + s.unit;
            api.onChange(params);
          });
        });
      }
      paint();
    },
    apply(sourceCanvas, params) {
      const c = document.createElement("canvas");
      c.width = sourceCanvas.width; c.height = sourceCanvas.height;
      const ctx = c.getContext("2d");
      ctx.filter = cssFilterString(params);
      ctx.drawImage(sourceCanvas, 0, 0);
      return c;
    },
  });
})();
