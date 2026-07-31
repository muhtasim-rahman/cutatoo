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
    defaultParams() { return { width: 4, color: "#2B1B12", radius: 0, position: "outside" }; },
    renderPanel(host, params, api) {
      function paint() {
        host.innerHTML = `
          <div class="field-row">
            <span class="field-label">Position</span>
          </div>
          <div class="segmented" id="bdPosSeg" style="margin-bottom:12px;">
            <button data-pos="outside" class="${params.position === "outside" ? "active" : ""}">Outside</button>
            <button data-pos="inside" class="${params.position === "inside" ? "active" : ""}">Inside</button>
          </div>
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
        S.$all("#bdPosSeg button", host).forEach((b) => b.addEventListener("click", () => { params.position = b.dataset.pos; paint(); api.onChange(params); }));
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
      const ctx = c.getContext("2d");

      if (params.position === "inside" || borderPx === 0) {
        c.width = iw; c.height = ih;
        ctx.save();
        if (radiusPx > 0) { roundRectPath(ctx, 0, 0, iw, ih, radiusPx); ctx.clip(); }
        ctx.drawImage(sourceCanvas, 0, 0);
        ctx.restore();
        if (borderPx > 0) {
          ctx.save();
          const inset = borderPx / 2;
          const innerR = Math.max(0, radiusPx - inset);
          if (radiusPx > 0) roundRectPath(ctx, inset, inset, iw - borderPx, ih - borderPx, innerR);
          else { ctx.beginPath(); ctx.rect(inset, inset, iw - borderPx, ih - borderPx); }
          ctx.lineWidth = borderPx;
          ctx.strokeStyle = params.color;
          ctx.stroke();
          ctx.restore();
        }
      } else {
        c.width = iw + borderPx * 2; c.height = ih + borderPx * 2;
        ctx.fillStyle = params.color;
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.save();
        if (radiusPx > 0) { roundRectPath(ctx, borderPx, borderPx, iw, ih, radiusPx); ctx.clip(); }
        ctx.drawImage(sourceCanvas, borderPx, borderPx);
        ctx.restore();
      }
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
