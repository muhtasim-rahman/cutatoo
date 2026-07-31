/* ===========================================================
   CUTATOO — Crop tool (plugin)
   Uses api.overlayHost (positioned over the live canvas) for
   drag handles instead of live-redrawing the canvas itself.
=========================================================== */
(function () {
  "use strict";
  const P = window.CutatooPipeline;
  const S = window.Cutatoo;

  const RATIOS = [
    { id: "free", label: "Free", ratio: null },
    { id: "1x1", label: "1:1", ratio: 1 },
    { id: "4x3", label: "4:3", ratio: 4 / 3 },
    { id: "3x4", label: "3:4", ratio: 3 / 4 },
    { id: "16x9", label: "16:9", ratio: 16 / 9 },
    { id: "9x16", label: "9:16", ratio: 9 / 16 },
  ];

  P.registerTool("crop", {
    id: "crop",
    label: "Crop",
    icon: `<svg viewBox="0 0 24 24" fill="none"><path d="M7 2.5v14A1.5 1.5 0 0 0 8.5 18H21" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M17 21.5v-14A1.5 1.5 0 0 0 15.5 6H3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    skipLivePreview: true,
    defaultParams() { return { ratioId: "free", box: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 } }; },
    renderPanel(host, params, api) {
      const overlay = api.overlayHost;
      overlay.innerHTML = `
        <div class="crop-box" id="cropBoxEl">
          <div class="crop-handle" data-h="nw" style="top:-9px;left:-9px;cursor:nwse-resize;"></div>
          <div class="crop-handle" data-h="ne" style="top:-9px;right:-9px;cursor:nesw-resize;"></div>
          <div class="crop-handle" data-h="sw" style="bottom:-9px;left:-9px;cursor:nesw-resize;"></div>
          <div class="crop-handle" data-h="se" style="bottom:-9px;right:-9px;cursor:nwse-resize;"></div>
        </div>
      `;
      overlay.style.pointerEvents = "auto";

      function paintPanel() {
        host.innerHTML = `
          <div class="chip-grid">
            ${RATIOS.map((r) => `<button class="chip ${params.ratioId === r.id ? "selected" : ""}" data-id="${r.id}"><span>${r.label}</span></button>`).join("")}
          </div>
        `;
        S.$all(".chip", host).forEach((chip) => {
          chip.addEventListener("click", () => {
            params.ratioId = chip.dataset.id;
            applyRatioToBox();
            paintPanel();
            api.onChange(params);
          });
        });
      }

      function currentRatio() {
        const r = RATIOS.find((x) => x.id === params.ratioId);
        return r ? r.ratio : null;
      }

      function applyRatioToBox() {
        const ratio = currentRatio();
        if (!ratio) return;
        const iw = api.sourceCanvas.width, ih = api.sourceCanvas.height;
        const imgRatio = iw / ih;
        let w, h;
        if (ratio > imgRatio) { w = 0.86; h = (w * iw) / ratio / ih; }
        else { h = 0.86; w = (h * ih * ratio) / iw; }
        params.box = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
        renderBox();
      }

      function renderBox() {
        const el = S.$("#cropBoxEl", overlay);
        if (!el) return;
        el.style.left = params.box.x * 100 + "%";
        el.style.top = params.box.y * 100 + "%";
        el.style.width = params.box.w * 100 + "%";
        el.style.height = params.box.h * 100 + "%";
      }

      function clampBox(b) {
        b.w = Math.min(1, Math.max(0.05, b.w));
        b.h = Math.min(1, Math.max(0.05, b.h));
        b.x = Math.min(1 - b.w, Math.max(0, b.x));
        b.y = Math.min(1 - b.h, Math.max(0, b.y));
        return b;
      }

      function wireDrag() {
        const boxEl = S.$("#cropBoxEl", overlay);
        let mode = null, startPointer = null, startBox = null;

        function onDown(e, m) {
          e.preventDefault(); e.stopPropagation();
          mode = m;
          startPointer = { x: e.clientX, y: e.clientY };
          startBox = Object.assign({}, params.box);
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }
        function onMove(e) {
          const rect = overlay.getBoundingClientRect();
          const dx = (e.clientX - startPointer.x) / rect.width;
          const dy = (e.clientY - startPointer.y) / rect.height;
          let b = Object.assign({}, startBox);
          const ratio = currentRatio();

          if (mode === "move") {
            b.x = startBox.x + dx; b.y = startBox.y + dy;
          } else {
            if (mode.includes("e")) b.w = startBox.w + dx;
            if (mode.includes("s")) b.h = startBox.h + dy;
            if (mode.includes("w")) { b.w = startBox.w - dx; b.x = startBox.x + dx; }
            if (mode.includes("n")) { b.h = startBox.h - dy; b.y = startBox.y + dy; }
            if (ratio) {
              const iw = api.sourceCanvas.width, ih = api.sourceCanvas.height;
              b.h = (b.w * iw) / ratio / ih;
              if (mode.includes("n")) b.y = startBox.y + startBox.h - b.h;
            }
          }
          params.box = clampBox(b);
          renderBox();
        }
        function onUp() {
          mode = null;
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          api.onChange(params);
        }
        boxEl.addEventListener("pointerdown", (e) => {
          if (e.target.classList.contains("crop-handle")) return;
          onDown(e, "move");
        });
        S.$all(".crop-handle", boxEl).forEach((h) => h.addEventListener("pointerdown", (e) => onDown(e, h.dataset.h)));
      }

      paintPanel();
      renderBox();
      wireDrag();

      api._cropCleanup = () => { overlay.innerHTML = ""; overlay.style.pointerEvents = "none"; };
    },
    cleanup(api) { if (api._cropCleanup) api._cropCleanup(); },
    apply(sourceCanvas, params) {
      const iw = sourceCanvas.width, ih = sourceCanvas.height;
      const b = params.box;
      const sx = b.x * iw, sy = b.y * ih, sw = b.w * iw, sh = b.h * ih;
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(sw)); c.height = Math.max(1, Math.round(sh));
      c.getContext("2d").drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, c.width, c.height);
      return c;
    },
  });
})();
