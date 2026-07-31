/* ===========================================================
   SNAPKIT — Crop tool
   Crop box stored as fractions (0..1) of the image dimensions.
=========================================================== */
(function () {
  "use strict";
  const S = window.Snapkit;

  const RATIOS = [
    { id: "free", label: "Free", ratio: null },
    { id: "1x1", label: "1:1", ratio: 1 },
    { id: "4x3", label: "4:3", ratio: 4 / 3 },
    { id: "3x4", label: "3:4", ratio: 3 / 4 },
    { id: "16x9", label: "16:9", ratio: 16 / 9 },
    { id: "9x16", label: "9:16", ratio: 9 / 16 },
  ];

  let image = null;
  let selectedRatioId = "free";
  let customW = 5, customH = 7;
  let box = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
  let resultCanvas = null;

  function currentRatio() {
    if (selectedRatioId === "custom") return customW / customH;
    const r = RATIOS.find((x) => x.id === selectedRatioId);
    return r ? r.ratio : null;
  }

  function applyRatioToBox() {
    const ratio = currentRatio();
    if (!ratio || !image) return;
    const iw = image.naturalWidth, ih = image.naturalHeight;
    const imgRatio = iw / ih;
    let w, h;
    if (ratio > imgRatio) { w = 0.86; h = (w * iw / ratio) / ih; }
    else { h = 0.86; w = (h * ih * ratio) / iw; }
    box = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
    renderBox();
  }

  function render() {
    const body = S.$("#cropBody");
    body.innerHTML = `
      <div class="card">
        <div class="section-title">Aspect ratio</div>
        <div class="chip-grid" id="cropRatios">
          ${RATIOS.map(r => `<button class="chip ${r.id === selectedRatioId ? "selected" : ""}" data-id="${r.id}"><span>${r.label}</span></button>`).join("")}
          <button class="chip ${selectedRatioId === "custom" ? "selected" : ""}" data-id="custom"><span>Custom</span></button>
        </div>
        ${selectedRatioId === "custom" ? `
        <div class="dim-pair" style="margin-top:12px;">
          <input type="number" id="customRatioW" min="1" value="${customW}">
          <span class="dim-x">:</span>
          <input type="number" id="customRatioH" min="1" value="${customH}">
        </div>` : ""}
      </div>

      <div class="card">
        <div class="section-title">Drag to adjust</div>
        <div class="stage" id="cropStage" style="${image ? "" : "min-height:220px;"}">
          ${image ? `
            <img id="cropImg" src="${image.src}">
            <div id="cropBoxEl" style="position:absolute;box-shadow:0 0 0 9999px rgba(12,13,20,0.5);border:2px solid var(--accent);cursor:move;">
              <div class="crop-handle" data-h="nw" style="position:absolute;top:-7px;left:-7px;width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid var(--primary);cursor:nwse-resize;"></div>
              <div class="crop-handle" data-h="ne" style="position:absolute;top:-7px;right:-7px;width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid var(--primary);cursor:nesw-resize;"></div>
              <div class="crop-handle" data-h="sw" style="position:absolute;bottom:-7px;left:-7px;width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid var(--primary);cursor:nesw-resize;"></div>
              <div class="crop-handle" data-h="se" style="position:absolute;bottom:-7px;right:-7px;width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid var(--primary);cursor:nwse-resize;"></div>
            </div>
          ` : `<div class="empty-note">Upload an image to crop</div>`}
        </div>
        <button class="btn btn-primary" id="cropApplyBtn" ${image ? "" : "disabled"}>Apply crop</button>
      </div>

      <div id="cropResultWrap"></div>
    `;

    S.$all("#cropRatios .chip", body).forEach((chip) => {
      chip.addEventListener("click", () => {
        selectedRatioId = chip.dataset.id;
        render();
        applyRatioToBox();
      });
    });
    const cw = S.$("#customRatioW", body), ch = S.$("#customRatioH", body);
    if (cw) cw.addEventListener("input", () => { customW = parseFloat(cw.value) || 1; applyRatioToBox(); });
    if (ch) ch.addEventListener("input", () => { customH = parseFloat(ch.value) || 1; applyRatioToBox(); });

    if (image) wireDrag();
    renderBox();

    const applyBtn = S.$("#cropApplyBtn", body);
    if (applyBtn) applyBtn.addEventListener("click", doCrop);
  }

  function renderBox() {
    const el = S.$("#cropBoxEl");
    if (!el) return;
    el.style.left = box.x * 100 + "%";
    el.style.top = box.y * 100 + "%";
    el.style.width = box.w * 100 + "%";
    el.style.height = box.h * 100 + "%";
  }

  function wireDrag() {
    const stage = S.$("#cropStage");
    const boxEl = S.$("#cropBoxEl");
    let mode = null; // 'move' | handle name
    let startPointer = null;
    let startBox = null;
    const ratio = currentRatio();

    function stageRect() { return stage.getBoundingClientRect(); }

    function toFraction(dxPx, dyPx) {
      const r = stageRect();
      return { dx: dxPx / r.width, dy: dyPx / r.height };
    }

    function clampBox(b) {
      b.w = S.clamp(b.w, 0.05, 1);
      b.h = S.clamp(b.h, 0.05, 1);
      b.x = S.clamp(b.x, 0, 1 - b.w);
      b.y = S.clamp(b.y, 0, 1 - b.h);
      return b;
    }

    function onPointerDown(e, m) {
      e.preventDefault();
      mode = m;
      startPointer = { x: e.clientX, y: e.clientY };
      startBox = Object.assign({}, box);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    }

    function onPointerMove(e) {
      const { dx, dy } = toFraction(e.clientX - startPointer.x, e.clientY - startPointer.y);
      let b = Object.assign({}, startBox);
      const r = currentRatio();

      if (mode === "move") {
        b.x = startBox.x + dx;
        b.y = startBox.y + dy;
      } else {
        if (mode.includes("e")) b.w = startBox.w + dx;
        if (mode.includes("s")) b.h = startBox.h + dy;
        if (mode.includes("w")) { b.w = startBox.w - dx; b.x = startBox.x + dx; }
        if (mode.includes("n")) { b.h = startBox.h - dy; b.y = startBox.y + dy; }

        if (r) {
          const imgRatio = image.naturalWidth / image.naturalHeight;
          // keep width authoritative, derive height to match true pixel ratio
          const targetHFrac = (b.w * imgRatio) / r / imgRatio; // simplifies below
          b.h = (b.w * image.naturalWidth) / r / image.naturalHeight;
          if (mode.includes("n")) b.y = startBox.y + startBox.h - b.h;
        }
      }
      box = clampBox(b);
      renderBox();
    }

    function onPointerUp() {
      mode = null;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    }

    boxEl.addEventListener("pointerdown", (e) => {
      if (e.target.classList.contains("crop-handle")) return;
      onPointerDown(e, "move");
    });
    S.$all(".crop-handle", boxEl).forEach((h) => {
      h.addEventListener("pointerdown", (e) => onPointerDown(e, h.dataset.h));
    });
  }

  function doCrop() {
    if (!image) return;
    const iw = image.naturalWidth, ih = image.naturalHeight;
    const sx = box.x * iw, sy = box.y * ih, sw = box.w * iw, sh = box.h * ih;
    resultCanvas = S.makeCanvas(sw, sh);
    resultCanvas.getContext("2d").drawImage(image, sx, sy, sw, sh, 0, 0, resultCanvas.width, resultCanvas.height);
    renderResult();
  }

  function renderResult() {
    const wrap = S.$("#cropResultWrap");
    wrap.innerHTML = `
      <div class="card">
        <div class="section-title">Result</div>
        <div class="stage"><img src="${resultCanvas.toDataURL("image/png")}"></div>
        <button class="btn btn-accent" id="cropDownloadBtn" style="margin-top:14px;">Download</button>
      </div>
    `;
    S.$("#cropDownloadBtn", wrap).addEventListener("click", () => {
      S.openDownloadModal([{ label: "Cropped image", getCanvas: () => resultCanvas }]);
    });
  }

  S.registerTool("crop", {
    onImageChange(img) {
      image = img;
      box = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
      resultCanvas = null;
      render();
    },
    onActivate(img) { image = img; render(); },
  });
})();
