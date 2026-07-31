/* ===========================================================
   CUTATOO — Resize tool (plugin)
=========================================================== */
(function () {
  "use strict";
  const P = window.CutatooPipeline;
  const S = window.Cutatoo;

  P.registerTool("resize", {
    id: "resize",
    label: "Resize",
    icon: `<svg viewBox="0 0 24 24" fill="none"><path d="M4 14v6h6M20 10V4h-6M20 4l-7 7M4 20l7-7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    skipLivePreview: true,
    defaultParams(sourceCanvas) { return { w: sourceCanvas.width, h: sourceCanvas.height, lock: true }; },
    renderPanel(host, params, api) {
      const origRatio = api.sourceCanvas.width / api.sourceCanvas.height;
      function paint() {
        host.innerHTML = `
          <div class="dim-pair" style="margin-bottom:12px;">
            <input type="number" id="rzW" min="1" value="${params.w}">
            <button class="icon-btn sm" id="rzLock" title="${params.lock ? "Unlock" : "Lock"} aspect ratio">
              ${params.lock
                ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="5" y="10.5" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="1.6"/></svg>`
                : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="5" y="10.5" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 7.5-2" stroke="currentColor" stroke-width="1.6"/></svg>`}
            </button>
            <input type="number" id="rzH" min="1" value="${params.h}">
          </div>
          <div class="segmented" id="rzPercents">
            <button data-p="100">100%</button><button data-p="75">75%</button><button data-p="50">50%</button><button data-p="25">25%</button>
          </div>
        `;
        const wInput = S.$("#rzW", host), hInput = S.$("#rzH", host);
        wInput.addEventListener("input", () => {
          params.w = parseInt(wInput.value, 10) || 1;
          if (params.lock) { params.h = Math.round(params.w / origRatio); hInput.value = params.h; }
          api.onChange(params);
        });
        hInput.addEventListener("input", () => {
          params.h = parseInt(hInput.value, 10) || 1;
          if (params.lock) { params.w = Math.round(params.h * origRatio); wInput.value = params.w; }
          api.onChange(params);
        });
        S.$("#rzLock", host).addEventListener("click", () => { params.lock = !params.lock; paint(); });
        S.$all("#rzPercents button", host).forEach((btn) => {
          btn.addEventListener("click", () => {
            const p = parseInt(btn.dataset.p, 10) / 100;
            params.w = Math.round(api.sourceCanvas.width * p);
            params.h = Math.round(api.sourceCanvas.height * p);
            paint();
            api.onChange(params);
          });
        });
      }
      paint();
    },
    apply(sourceCanvas, params) {
      const c = document.createElement("canvas");
      c.width = Math.max(1, params.w); c.height = Math.max(1, params.h);
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sourceCanvas, 0, 0, c.width, c.height);
      return c;
    },
  });
})();
