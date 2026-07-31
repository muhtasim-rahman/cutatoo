/* ===========================================================
   CUTATOO — Text layer tool
   Adds an editable, movable/resizable Fabric text layer instead
   of baking text into the raster image — matches "Layers" model.
=========================================================== */
(function () {
  "use strict";
  const L = window.CutatooLayers;
  const S = window.Cutatoo;

  const FONTS = ["Sora", "Inter", "Georgia", "Courier New", "Comic Sans MS"];

  function currentTextObject() {
    const active = L.getCanvas() && L.getCanvas().getActiveObject();
    return active && active.type === "textbox" ? active : null;
  }

  L.registerLayerTool("text", {
    id: "text",
    label: "Text",
    icon: `<svg viewBox="0 0 24 24" fill="none"><path d="M5 5h14M12 5v14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    onOpen(host, api) {
      function paint() {
        const obj = currentTextObject();
        if (!obj) {
          host.innerHTML = `<button class="btn btn-primary" id="txAddBtn">+ Add text</button>`;
          S.$("#txAddBtn", host).addEventListener("click", () => {
            const canvas = L.getCanvas();
            const tb = new fabric.Textbox("Double-tap to edit", {
              left: canvas.width * 0.2, top: canvas.height * 0.4,
              width: canvas.width * 0.6,
              fontSize: Math.round(canvas.width * 0.06),
              fontFamily: "Sora", fill: "#2B1B12", editable: true,
            });
            L.addObject(tb, "text", "Add text");
            canvas.setActiveObject(tb);
            tb.enterEditing();
            paint();
          });
          return;
        }
        host.innerHTML = `
          <input type="text" id="txContent" value="${S.escapeHtml(obj.text || "")}" style="margin-bottom:10px;">
          <div class="two-col" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
            <select id="txFont" style="border:1px solid var(--border);border-radius:8px;padding:9px;background:var(--surface-sunk);color:var(--ink);">
              ${FONTS.map((f) => `<option value="${f}" ${obj.fontFamily === f ? "selected" : ""}>${f}</option>`).join("")}
            </select>
            <input type="color" id="txColor" value="${toHex(obj.fill)}">
          </div>
          <div class="btn-row" style="margin-bottom:10px;">
            <button class="btn ${obj.fontWeight === "bold" ? "btn-primary" : "btn-ghost"}" id="txBold" style="font-weight:800;">B</button>
            <button class="btn ${obj.fontStyle === "italic" ? "btn-primary" : "btn-ghost"}" id="txItalic" style="font-style:italic;">I</button>
            <button class="btn ${obj.underline ? "btn-primary" : "btn-ghost"}" id="txUnderline" style="text-decoration:underline;">U</button>
          </div>
          <div class="segmented" id="txAlign" style="margin-bottom:10px;">
            <button data-a="left" class="${obj.textAlign === "left" ? "active" : ""}">Left</button>
            <button data-a="center" class="${obj.textAlign === "center" ? "active" : ""}">Center</button>
            <button data-a="right" class="${obj.textAlign === "right" ? "active" : ""}">Right</button>
          </div>
          <div class="field-row"><span class="field-label">Size</span><span class="field-value" id="txSizeVal">${Math.round(obj.fontSize)}px</span></div>
          <input type="range" id="txSize" min="10" max="200" value="${Math.round(obj.fontSize)}" style="margin-bottom:10px;">
          <div class="field-row"><span class="field-label">Letter spacing</span><span class="field-value" id="txSpaceVal">${obj.charSpacing || 0}</span></div>
          <input type="range" id="txSpace" min="-50" max="400" value="${obj.charSpacing || 0}" style="margin-bottom:10px;">
          <button class="btn btn-ghost" id="txAddAnotherBtn">+ Add another text</button>
        `;

        const canvas = L.getCanvas();
        function mutate(fn) { L.withLayerCommand("Edit text", () => fn()); canvas.renderAll(); }

        S.$("#txContent", host).addEventListener("input", (e) => mutate(() => obj.set("text", e.target.value)));
        S.$("#txFont", host).addEventListener("change", (e) => mutate(() => obj.set("fontFamily", e.target.value)));
        S.$("#txColor", host).addEventListener("input", (e) => mutate(() => obj.set("fill", e.target.value)));
        S.$("#txBold", host).addEventListener("click", () => { mutate(() => obj.set("fontWeight", obj.fontWeight === "bold" ? "normal" : "bold")); paint(); });
        S.$("#txItalic", host).addEventListener("click", () => { mutate(() => obj.set("fontStyle", obj.fontStyle === "italic" ? "normal" : "italic")); paint(); });
        S.$("#txUnderline", host).addEventListener("click", () => { mutate(() => obj.set("underline", !obj.underline)); paint(); });
        S.$all("#txAlign button", host).forEach((b) => b.addEventListener("click", () => { mutate(() => obj.set("textAlign", b.dataset.a)); paint(); }));
        S.$("#txSize", host).addEventListener("input", (e) => { obj.set("fontSize", parseInt(e.target.value, 10)); canvas.renderAll(); S.$("#txSizeVal", host).textContent = e.target.value + "px"; });
        S.$("#txSpace", host).addEventListener("input", (e) => { obj.set("charSpacing", parseInt(e.target.value, 10)); canvas.renderAll(); S.$("#txSpaceVal", host).textContent = e.target.value; });
        S.$("#txAddAnotherBtn", host).addEventListener("click", () => { canvas.discardActiveObject(); canvas.renderAll(); paint(); });
      }
      paint();
    },
    onClose() { /* nothing to tear down — Fabric objects persist as layers */ },
  });

  function toHex(fill) {
    if (!fill || typeof fill !== "string") return "#2b1b12";
    if (fill.startsWith("#")) return fill;
    return "#2b1b12";
  }
})();
