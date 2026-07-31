/* ===========================================================
   SNAPKIT — Watermark tool
=========================================================== */
(function () {
  "use strict";
  const S = window.Snapkit;

  let image = null;
  let text = "Snapkit";
  let fontSize = 5;     // % of image width
  let opacity = 70;      // %
  let color = "#ffffff";
  let position = "br";   // 3x3 grid: tl,tc,tr,ml,mc,mr,bl,bc,br
  let resultCanvas = null;

  const POSITIONS = ["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"];

  function positionStyle(pos) {
    const map = {
      tl: "top:6%; left:5%;", tc: "top:6%; left:50%; transform:translateX(-50%);", tr: "top:6%; right:5%;",
      ml: "top:50%; left:5%; transform:translateY(-50%);", mc: "top:50%; left:50%; transform:translate(-50%,-50%);", mr: "top:50%; right:5%; transform:translateY(-50%);",
      bl: "bottom:6%; left:5%;", bc: "bottom:6%; left:50%; transform:translateX(-50%);", br: "bottom:6%; right:5%;",
    };
    return map[pos];
  }

  function render() {
    const body = S.$("#watermarkBody");
    body.innerHTML = `
      <div class="card">
        <div class="section-title">Text</div>
        <input type="text" id="wmText" value="${text.replace(/"/g, "&quot;")}" placeholder="Your watermark text" ${image ? "" : "disabled"}>
      </div>

      <div class="card">
        <div class="two-col">
          <div>
            <div class="section-title">Position</div>
            <div class="pos-grid" id="wmPosGrid">
              ${POSITIONS.map(p => `<div class="pos-cell ${p === position ? "selected" : ""}" data-p="${p}"></div>`).join("")}
            </div>
          </div>
          <div>
            <div class="section-title">Color</div>
            <input type="color" id="wmColor" value="${color}" ${image ? "" : "disabled"}>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="slider-block">
          <div class="field-row"><span class="field-label">Size</span><span class="field-value" id="wmSizeVal">${fontSize}%</span></div>
          <input type="range" id="wmSize" min="2" max="15" value="${fontSize}" ${image ? "" : "disabled"}>
        </div>
        <div class="slider-block">
          <div class="field-row"><span class="field-label">Opacity</span><span class="field-value" id="wmOpacityVal">${opacity}%</span></div>
          <input type="range" id="wmOpacity" min="10" max="100" value="${opacity}" ${image ? "" : "disabled"}>
        </div>
      </div>

      <div class="card">
        <div class="section-title">Preview</div>
        <div class="stage" id="wmStage" style="min-height:200px;">
          ${image ? `
            <img src="${image.src}">
            <div id="wmPreviewText" style="position:absolute; ${positionStyle(position)} font-family:'Sora',sans-serif; font-weight:700; font-size:${fontSize}%; color:${color}; opacity:${opacity / 100}; white-space:nowrap; text-shadow:0 1px 3px rgba(0,0,0,0.35);">${escapeHtml(text)}</div>
          ` : `<div class="empty-note">Upload an image to add a watermark</div>`}
        </div>
        <button class="btn btn-primary" id="wmApplyBtn" ${image ? "" : "disabled"}>Apply watermark</button>
      </div>

      <div id="wmResultWrap"></div>
    `;

    const stage = S.$("#wmStage", body);

    const txt = S.$("#wmText", body);
    if (txt) txt.addEventListener("input", () => { text = txt.value; updatePreview(); });
    const colorInput = S.$("#wmColor", body);
    if (colorInput) colorInput.addEventListener("input", () => { color = colorInput.value; updatePreview(); });
    const sizeInput = S.$("#wmSize", body);
    if (sizeInput) sizeInput.addEventListener("input", () => { fontSize = parseInt(sizeInput.value, 10); S.$("#wmSizeVal", body).textContent = fontSize + "%"; updatePreview(); });
    const opacityInput = S.$("#wmOpacity", body);
    if (opacityInput) opacityInput.addEventListener("input", () => { opacity = parseInt(opacityInput.value, 10); S.$("#wmOpacityVal", body).textContent = opacity + "%"; updatePreview(); });

    S.$all("#wmPosGrid .pos-cell", body).forEach((cell) => {
      cell.addEventListener("click", () => { position = cell.dataset.p; render(); });
    });

    const applyBtn = S.$("#wmApplyBtn", body);
    if (applyBtn) applyBtn.addEventListener("click", doApply);
  }

  function escapeHtml(s) { return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  function updatePreview() {
    const el = S.$("#wmPreviewText");
    if (!el) return;
    el.textContent = text;
    el.style.fontSize = fontSize + "%";
    el.style.color = color;
    el.style.opacity = opacity / 100;
  }

  function doApply() {
    if (!image || !text.trim()) return;
    const iw = image.naturalWidth, ih = image.naturalHeight;
    resultCanvas = S.makeCanvas(iw, ih);
    const ctx = resultCanvas.getContext("2d");
    ctx.drawImage(image, 0, 0);

    const px = (fontSize / 100) * iw;
    ctx.font = `700 ${px}px Sora, sans-serif`;
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity / 100;
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = px * 0.15;

    const padX = iw * 0.05, padY = ih * 0.06;
    const metrics = ctx.measureText(text);
    const textW = metrics.width;
    const textH = px;

    let x, y;
    if (position.includes("l")) { x = padX; ctx.textAlign = "left"; }
    else if (position.includes("r")) { x = iw - padX; ctx.textAlign = "right"; }
    else { x = iw / 2; ctx.textAlign = "center"; }

    if (position[0] === "t") { y = padY + textH; }
    else if (position[0] === "m") { y = ih / 2 + textH / 3; }
    else { y = ih - padY; }

    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
    renderResult();
  }

  function renderResult() {
    const wrap = S.$("#wmResultWrap");
    wrap.innerHTML = `
      <div class="card">
        <div class="section-title">Result</div>
        <div class="stage"><img src="${resultCanvas.toDataURL("image/png")}"></div>
        <button class="btn btn-accent" id="wmDownloadBtn" style="margin-top:14px;">Download</button>
      </div>
    `;
    S.$("#wmDownloadBtn", wrap).addEventListener("click", () => {
      S.openDownloadModal([{ label: "Watermarked image", getCanvas: () => resultCanvas }]);
    });
  }

  S.registerTool("watermark", {
    onImageChange(img) { image = img; resultCanvas = null; render(); },
    onActivate(img) { image = img; render(); },
  });
})();
