/* ===========================================================
   CUTATOO — Border tool (plugin)
=========================================================== */
(function () {
  "use strict";
  const P = window.CutatooPipeline;
  const S = window.Cutatoo;

  P.registerTool("border", {
    id: "border",
    label: "Border",
    icon: `<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" stroke-width="2.2"/></svg>`,
    defaultParams() { return { width: 4, color: "#2B1B12", radius: 0 }; },
    renderPanel(host, params, api) {
      function paint() {
        host.innerHTML = `
          <div class="field-row">
            <span class="field-label">Thickness</span>
            <span class="field-value">${params.width}%</span>
          </div>
          <input type="range" id="bdWidth" min="0" max="15" value="${params.width}" style="margin-bottom:12px;">
          <div class="field-row">
            <span class="field-label">Corner radius</span>
            <span class="field-value">${params.radius}%</span>
          </div>
          <input type="range" id="bdRadius" min="0" max="30" value="${params.radius}" style="margin-bottom:12px;">
          <div class="field-row">
            <span class="field-label">Color</span>
            <input type="color" id="bdColor" value="${params.color}">
          </div>
        `;
        S.$("#bdWidth", host).addEventListener("input", (e) => { params.width = parseInt(e.target.value, 10); host.querySelectorAll(".field-value")[0].textContent = params.width + "%"; api.onChange(params); });
        S.$("#bdRadius", host).addEventListener("input", (e) => { params.radius = parseInt(e.target.value, 10); host.querySelectorAll(".field-value")[1].textContent = params.radius + "%"; api.onChange(params); });
        S.$("#bdColor", host).addEventListener("input", (e) => { params.color = e.target.value; api.onChange(params); });
      }
      paint();
    },
    apply(sourceCanvas, params) {
      const iw = sourceCanvas.width, ih = sourceCanvas.height;
      const shortSide = Math.min(iw, ih);
      const borderPx = Math.round((params.width / 100) * shortSide);
      const radiusPx = Math.round((params.radius / 100) * shortSide);
      const c = document.createElement("canvas");
      c.width = iw + borderPx * 2; c.height = ih + borderPx * 2;
      const ctx = c.getContext("2d");
      ctx.fillStyle = params.color;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.save();
      if (radiusPx > 0) {
        roundRectPath(ctx, borderPx, borderPx, iw, ih, radiusPx);
        ctx.clip();
      }
      ctx.drawImage(sourceCanvas, borderPx, borderPx);
      ctx.restore();
      return c;
    },
  });

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
})();
