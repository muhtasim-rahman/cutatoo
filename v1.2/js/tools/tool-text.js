/* ===========================================================
   CUTATOO — Text tool (plugin)
=========================================================== */
(function () {
  "use strict";
  const P = window.CutatooPipeline;
  const S = window.Cutatoo;

  const POSITIONS = ["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"];

  P.registerTool("text", {
    id: "text",
    label: "Text",
    icon: `<svg viewBox="0 0 24 24" fill="none"><path d="M5 5h14M12 5v14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    defaultParams() { return { text: "", size: 6, opacity: 85, color: "#ffffff", position: "br" }; },
    renderPanel(host, params, api) {
      function paint() {
        host.innerHTML = `
          <input type="text" id="txText" placeholder="Add text…" value="${S.escapeHtml(params.text)}" style="margin-bottom:12px;">
          <div class="two-col" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
            <div>
              <div class="field-row"><span class="field-label">Position</span></div>
              <div class="pos-grid">${POSITIONS.map((p) => `<div class="pos-cell ${p === params.position ? "selected" : ""}" data-p="${p}"></div>`).join("")}</div>
            </div>
            <div>
              <div class="field-row"><span class="field-label">Color</span></div>
              <input type="color" id="txColor" value="${params.color}">
            </div>
          </div>
          <div class="field-row"><span class="field-label">Size</span><span class="field-value">${params.size}%</span></div>
          <input type="range" id="txSize" min="2" max="16" value="${params.size}" style="margin-bottom:12px;">
          <div class="field-row"><span class="field-label">Opacity</span><span class="field-value">${params.opacity}%</span></div>
          <input type="range" id="txOpacity" min="10" max="100" value="${params.opacity}">
        `;
        S.$("#txText", host).addEventListener("input", (e) => { params.text = e.target.value; api.onChange(params); });
        S.$("#txColor", host).addEventListener("input", (e) => { params.color = e.target.value; api.onChange(params); });
        S.$all(".pos-cell", host).forEach((cell) => cell.addEventListener("click", () => { params.position = cell.dataset.p; paint(); api.onChange(params); }));
        S.$("#txSize", host).addEventListener("input", (e) => { params.size = parseInt(e.target.value, 10); host.querySelectorAll(".field-value")[0].textContent = params.size + "%"; api.onChange(params); });
        S.$("#txOpacity", host).addEventListener("input", (e) => { params.opacity = parseInt(e.target.value, 10); host.querySelectorAll(".field-value")[1].textContent = params.opacity + "%"; api.onChange(params); });
      }
      paint();
    },
    apply(sourceCanvas, params) {
      const c = document.createElement("canvas");
      c.width = sourceCanvas.width; c.height = sourceCanvas.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(sourceCanvas, 0, 0);
      if (!params.text || !params.text.trim()) return c;

      const iw = c.width, ih = c.height;
      const px = (params.size / 100) * iw;
      ctx.font = `700 ${px}px Sora, sans-serif`;
      ctx.fillStyle = params.color;
      ctx.globalAlpha = params.opacity / 100;
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = px * 0.15;

      const padX = iw * 0.05, padY = ih * 0.06;
      let x, y;
      if (params.position.includes("l")) { x = padX; ctx.textAlign = "left"; }
      else if (params.position.includes("r")) { x = iw - padX; ctx.textAlign = "right"; }
      else { x = iw / 2; ctx.textAlign = "center"; }

      if (params.position[0] === "t") y = padY + px;
      else if (params.position[0] === "m") y = ih / 2 + px / 3;
      else y = ih - padY;

      ctx.fillText(params.text, x, y);
      ctx.globalAlpha = 1;
      return c;
    },
  });
})();
