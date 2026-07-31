/* ===========================================================
   CUTATOO — Rotate & Flip tool (plugin)
=========================================================== */
(function () {
  "use strict";
  const P = window.CutatooPipeline;
  const S = window.Cutatoo;

  P.registerTool("rotate", {
    id: "rotate",
    label: "Rotate",
    icon: `<svg viewBox="0 0 24 24" fill="none"><path d="M20 11.5A8 8 0 1 1 17.6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M20 4.5v6h-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    defaultParams() { return { rotation90: 0, fineAngle: 0, flipH: false, flipV: false }; },
    renderPanel(host, params, api) {
      function paint() {
        host.innerHTML = `
          <div class="btn-row" style="margin-bottom:12px;">
            <button class="btn btn-ghost" id="rotL">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M9 4.5A8 8 0 1 0 17 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M9 1.5v6h-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              Rotate left
            </button>
            <button class="btn btn-ghost" id="rotR">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M15 4.5A8 8 0 1 1 7 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M15 1.5v6h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              Rotate right
            </button>
          </div>
          <div class="btn-row" style="margin-bottom:12px;">
            <button class="btn ${params.flipH ? "btn-primary" : "btn-ghost"}" id="flipH">Flip horizontal</button>
            <button class="btn ${params.flipV ? "btn-primary" : "btn-ghost"}" id="flipV">Flip vertical</button>
          </div>
          <div class="field-row"><span class="field-label">Straighten</span><span class="field-value">${params.fineAngle}°</span></div>
          <input type="range" id="fineAngle" min="-45" max="45" value="${params.fineAngle}">
        `;
        S.$("#rotL", host).addEventListener("click", () => { params.rotation90 = (params.rotation90 - 90 + 360) % 360; api.onChange(params); });
        S.$("#rotR", host).addEventListener("click", () => { params.rotation90 = (params.rotation90 + 90) % 360; api.onChange(params); });
        S.$("#flipH", host).addEventListener("click", () => { params.flipH = !params.flipH; paint(); api.onChange(params); });
        S.$("#flipV", host).addEventListener("click", () => { params.flipV = !params.flipV; paint(); api.onChange(params); });
        S.$("#fineAngle", host).addEventListener("input", (e) => {
          params.fineAngle = parseInt(e.target.value, 10);
          host.querySelector(".field-value").textContent = params.fineAngle + "°";
          api.onChange(params);
        });
      }
      paint();
    },
    apply(sourceCanvas, params) {
      const iw = sourceCanvas.width, ih = sourceCanvas.height;
      const totalDeg = params.rotation90 + params.fineAngle;
      const rad = (totalDeg * Math.PI) / 180;
      const newW = Math.abs(iw * Math.cos(rad)) + Math.abs(ih * Math.sin(rad));
      const newH = Math.abs(iw * Math.sin(rad)) + Math.abs(ih * Math.cos(rad));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(newW)); c.height = Math.max(1, Math.round(newH));
      const ctx = c.getContext("2d");
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate(rad);
      ctx.scale(params.flipH ? -1 : 1, params.flipV ? -1 : 1);
      ctx.drawImage(sourceCanvas, -iw / 2, -ih / 2);
      return c;
    },
  });
})();
