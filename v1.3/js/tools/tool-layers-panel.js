/* ===========================================================
   CUTATOO — Layers management panel
   Add/delete/duplicate/rename/hide/lock/opacity/reorder/blend
=========================================================== */
(function () {
  "use strict";
  const L = window.CutatooLayers;
  const S = window.Cutatoo;

  function typeIcon(type) {
    const map = {
      text: `<path d="M5 5h14M12 5v14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
      image: `<rect x="3" y="4.5" width="18" height="15" rx="2" stroke="currentColor" stroke-width="1.5"/>`,
      drawing: `<path d="M4 20l1-4.5L15.5 5 19 8.5 8.5 19 4 20Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
    };
    return `<svg viewBox="0 0 24 24" fill="none" width="15" height="15">${map[type] || `<rect x="5" y="5" width="14" height="14" rx="2" stroke="currentColor" stroke-width="1.5"/>`}</svg>`;
  }

  L.registerLayerTool("layers", {
    id: "layers",
    label: "Layers",
    icon: `<svg viewBox="0 0 24 24" fill="none"><path d="M12 3 3 8l9 5 9-5-9-5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    onOpen(host, api) {
      function paint() {
        const list = L.getLayerList();
        if (list.length === 0) {
          host.innerHTML = `<div class="empty-state" style="padding:20px 10px;"><div class="es-title">No layers yet</div><div class="es-sub">Use Text, Shapes, Image, or Draw to add one</div></div>`;
          return;
        }
        host.innerHTML = list.map((l, i) => `
          <div class="layer-row ${l.selected ? "selected" : ""}" data-idx="${i}">
            <span class="layer-type-icon">${typeIcon(l.type)}</span>
            <span class="layer-name" data-select="${i}">${S.escapeHtml(l.name)}</span>
            <button class="icon-btn sm" data-vis="${i}" title="Toggle visibility">${l.visible ? eyeOpen() : eyeClosed()}</button>
            <button class="icon-btn sm" data-lock="${i}" title="Lock">${l.locked ? lockClosed() : lockOpen()}</button>
            <button class="icon-btn sm" data-up="${i}" title="Bring forward">${arrowUp()}</button>
            <button class="icon-btn sm" data-dup="${i}" title="Duplicate">${dupIcon()}</button>
            <button class="icon-btn sm" data-del="${i}" title="Delete">${trashIcon()}</button>
          </div>
          ${l.selected ? `
          <div class="layer-detail">
            <div class="field-row"><span class="field-label">Opacity</span><span class="field-value" id="loVal">${Math.round(l.opacity * 100)}%</span></div>
            <input type="range" id="layerOpacity" min="0" max="100" value="${Math.round(l.opacity * 100)}">
            <div class="field-row" style="margin-top:10px;"><span class="field-label">Blend mode</span></div>
            <select id="layerBlend" style="width:100%;border:1px solid var(--border);border-radius:8px;padding:9px;background:var(--surface-sunk);color:var(--ink);">
              ${L.BLEND_MODES.map((b) => `<option value="${b.v}" ${l.blendMode === b.v ? "selected" : ""}>${b.label}</option>`).join("")}
            </select>
          </div>` : ""}
        `).join("");

        S.$all("[data-select]", host).forEach((el) => el.addEventListener("click", () => { L.selectLayer(list[+el.dataset.select].obj); paint(); }));
        S.$all("[data-vis]", host).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); const l = list[+el.dataset.vis]; L.setVisible(l.obj, !l.visible); paint(); }));
        S.$all("[data-lock]", host).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); const l = list[+el.dataset.lock]; L.setLocked(l.obj, !l.locked); paint(); }));
        S.$all("[data-up]", host).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); L.reorder(list[+el.dataset.up].obj, "up"); paint(); }));
        S.$all("[data-dup]", host).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); L.selectLayer(list[+el.dataset.dup].obj); L.duplicateSelected(); paint(); }));
        S.$all("[data-del]", host).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); L.selectLayer(list[+el.dataset.del].obj); L.removeSelected(); paint(); }));

        const opacitySlider = S.$("#layerOpacity", host);
        if (opacitySlider) {
          let before = null;
          opacitySlider.addEventListener("pointerdown", () => { before = L.snapshot(); });
          opacitySlider.addEventListener("input", (e) => {
            const l = list.find((x) => x.selected);
            if (l) { L.setOpacity(l.obj, e.target.value / 100); S.$("#loVal", host).textContent = e.target.value + "%"; }
          });
          opacitySlider.addEventListener("change", () => { if (before) { L.commitSnapshot(before, "Adjust opacity"); before = null; } });
        }
        const blendSelect = S.$("#layerBlend", host);
        if (blendSelect) {
          blendSelect.addEventListener("change", (e) => {
            const l = list.find((x) => x.selected);
            if (l) { L.setBlendMode(l.obj, e.target.value); paint(); }
          });
        }
      }
      paint();
      api._layersRepaint = paint;
    },
    onClose() {},
  });

  function eyeOpen() { return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/></svg>`; }
  function eyeClosed() { return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M3 3l18 18M10.6 10.6a3 3 0 0 0 4.2 4.2M6.5 6.7C4 8.3 2 12 2 12s4 7 10 7c1.8 0 3.4-.5 4.8-1.3M9.9 5.2A9.3 9.3 0 0 1 12 5c6 0 10 7 10 7a15 15 0 0 1-2 2.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`; }
  function lockOpen() { return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="5" y="10.5" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 7.5-2" stroke="currentColor" stroke-width="1.6"/></svg>`; }
  function lockClosed() { return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="5" y="10.5" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="1.6"/></svg>`; }
  function arrowUp() { return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 19V5M5 12l7-7 7 7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
  function dupIcon() { return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" stroke-width="1.6"/></svg>`; }
  function trashIcon() { return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`; }
})();
