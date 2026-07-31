/* ===========================================================
   CUTATOO — Draw (brush) layer tool
   Uses Fabric's free-drawing mode; each finished stroke becomes
   its own undoable layer command.
=========================================================== */
(function () {
  "use strict";
  const L = window.CutatooLayers;
  const S = window.Cutatoo;

  const PRESETS = [
    { id: "pencil", label: "Pencil", widthMul: 0.5, opacity: 1 },
    { id: "marker", label: "Marker", widthMul: 1.4, opacity: 0.95 },
    { id: "highlighter", label: "Highlighter", widthMul: 2.6, opacity: 0.35 },
  ];

  L.registerLayerTool("draw", {
    id: "draw",
    label: "Draw",
    icon: `<svg viewBox="0 0 24 24" fill="none"><path d="M4 20l1-4.5L15.5 5 19 8.5 8.5 19 4 20Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    onOpen(host, api) {
      const canvas = L.getCanvas();
      let preset = "pencil";
      let size = 6;
      let color = "#2B1B12";
      let beforeSnapshot = null;

      function applyBrush() {
        const p = PRESETS.find((x) => x.id === preset);
        const brush = new fabric.PencilBrush(canvas);
        brush.width = Math.max(1, Math.round(size * p.widthMul));
        brush.color = hexToRgba(color, p.opacity);
        canvas.freeDrawingBrush = brush;
      }

      function paint() {
        host.innerHTML = `
          <div class="segmented" id="drawPreset" style="margin-bottom:12px;">
            ${PRESETS.map((p) => `<button data-p="${p.id}" class="${p.id === preset ? "active" : ""}">${p.label}</button>`).join("")}
          </div>
          <div class="field-row"><span class="field-label">Size</span><span class="field-value" id="drawSizeVal">${size}px</span></div>
          <input type="range" id="drawSize" min="1" max="60" value="${size}" style="margin-bottom:12px;">
          <div class="field-row"><span class="field-label">Color</span><input type="color" id="drawColor" value="${color}"></div>
        `;
        S.$all("#drawPreset button", host).forEach((b) => b.addEventListener("click", () => { preset = b.dataset.p; paint(); applyBrush(); }));
        S.$("#drawSize", host).addEventListener("input", (e) => { size = parseInt(e.target.value, 10); S.$("#drawSizeVal", host).textContent = size + "px"; applyBrush(); });
        S.$("#drawColor", host).addEventListener("input", (e) => { color = e.target.value; applyBrush(); });
      }
      paint();
      applyBrush();

      canvas.isDrawingMode = true;
      const onPathStart = () => { beforeSnapshot = L.snapshot(); };
      const onPathCreated = (e) => {
        if (e.path) { e.path.cutatooType = "drawing"; e.path.name = "Drawing"; }
        if (beforeSnapshot) { L.commitSnapshot(beforeSnapshot, "Draw"); beforeSnapshot = null; }
      };
      canvas.on("mouse:down", onPathStart);
      canvas.on("path:created", onPathCreated);
      api._drawCleanup = () => {
        canvas.isDrawingMode = false;
        canvas.off("mouse:down", onPathStart);
        canvas.off("path:created", onPathCreated);
      };
    },
    onClose(api) { if (api._drawCleanup) api._drawCleanup(); },
  });

  function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
})();
