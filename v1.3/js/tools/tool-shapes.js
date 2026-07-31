/* ===========================================================
   CUTATOO — Shapes layer tool
=========================================================== */
(function () {
  "use strict";
  const L = window.CutatooLayers;
  const S = window.Cutatoo;

  const SHAPES = ["rectangle", "circle", "triangle", "line", "arrow", "star"];

  function shapeIcon(type) {
    const icons = {
      rectangle: `<rect x="4" y="6" width="16" height="12" rx="1.5" stroke="currentColor" stroke-width="1.6"/>`,
      circle: `<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.6"/>`,
      triangle: `<path d="M12 4l9 16H3L12 4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>`,
      line: `<path d="M4 20L20 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
      arrow: `<path d="M4 20L20 4M20 4h-7M20 4v7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
      star: `<path d="M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6-4.6-4.1 6.1-.6L12 3z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
    };
    return `<svg viewBox="0 0 24 24" fill="none">${icons[type]}</svg>`;
  }

  function makeShape(type, canvas, fill, stroke) {
    const cx = canvas.width / 2, cy = canvas.height / 2;
    const size = Math.min(canvas.width, canvas.height) * 0.3;
    const common = { fill, stroke, strokeWidth: 2, left: cx - size / 2, top: cy - size / 2 };
    switch (type) {
      case "rectangle": return new fabric.Rect(Object.assign({}, common, { width: size, height: size * 0.7 }));
      case "circle": return new fabric.Circle(Object.assign({}, common, { radius: size / 2 }));
      case "triangle": return new fabric.Triangle(Object.assign({}, common, { width: size, height: size }));
      case "line": return new fabric.Line([cx - size / 2, cy, cx + size / 2, cy], { stroke: stroke || fill, strokeWidth: 4, left: cx - size / 2, top: cy });
      case "arrow": {
        const line = new fabric.Line([0, 0, size, 0], { stroke: stroke || fill, strokeWidth: 4 });
        const head = new fabric.Triangle({ width: 16, height: 16, left: size - 8, top: -8, angle: 90, fill: stroke || fill });
        return new fabric.Group([line, head], { left: cx - size / 2, top: cy });
      }
      case "star": {
        const points = starPoints(5, size / 2, size / 4);
        return new fabric.Polygon(points, Object.assign({}, common, { left: cx - size / 2, top: cy - size / 2 }));
      }
      default: return new fabric.Rect(Object.assign({}, common, { width: size, height: size }));
    }
  }

  function starPoints(spikes, outerR, innerR) {
    const pts = [];
    const step = Math.PI / spikes;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = i * step - Math.PI / 2;
      pts.push({ x: outerR + r * Math.cos(a), y: outerR + r * Math.sin(a) });
    }
    return pts;
  }

  L.registerLayerTool("shapes", {
    id: "shapes",
    label: "Shapes",
    icon: `<svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="3.5" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.6"/><circle cx="16.5" cy="7.5" r="4" stroke="currentColor" stroke-width="1.6"/><path d="M4 20l4-8 4 8H4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    onOpen(host, api) {
      let fill = "#C97B3D", stroke = "#2B1B12";
      function paint() {
        host.innerHTML = `
          <div class="chip-grid" id="shapeGrid" style="margin-bottom:12px;">
            ${SHAPES.map((s) => `<button class="chip" data-shape="${s}">${shapeIcon(s)}<span>${s[0].toUpperCase() + s.slice(1)}</span></button>`).join("")}
          </div>
          <div class="two-col" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div><div class="field-label" style="margin-bottom:6px;">Fill</div><input type="color" id="shFill" value="${fill}"></div>
            <div><div class="field-label" style="margin-bottom:6px;">Stroke</div><input type="color" id="shStroke" value="${stroke}"></div>
          </div>
        `;
        S.$("#shFill", host).addEventListener("input", (e) => { fill = e.target.value; });
        S.$("#shStroke", host).addEventListener("input", (e) => { stroke = e.target.value; });
        S.$all(".chip", host).forEach((chip) => {
          chip.addEventListener("click", () => {
            const canvas = L.getCanvas();
            const shape = makeShape(chip.dataset.shape, canvas, fill, stroke);
            L.addObject(shape, chip.dataset.shape, "Add " + chip.dataset.shape);
          });
        });
      }
      paint();
    },
    onClose() {},
  });
})();
