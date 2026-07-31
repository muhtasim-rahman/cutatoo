/* ===========================================================
   SNAPKIT — core app module
   Shared across all tool files via window.Snapkit
=========================================================== */
window.Snapkit = (function () {
  "use strict";

  const state = {
    image: null,      // HTMLImageElement (original upload)
    fileBaseName: "image",
    tools: {},         // registered tool modules keyed by id
    activeTool: "split",
  };

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function estimateDataUrlBytes(dataUrl) {
    const base64 = dataUrl.split(",")[1] || "";
    return Math.round((base64.length * 3) / 4);
  }

  function stripExt(name) {
    const i = name.lastIndexOf(".");
    return i > 0 ? name.slice(0, i) : name;
  }

  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read file"));
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => resolve({ img, dataUrl: e.target.result });
        img.onerror = () => reject(new Error("Could not decode image"));
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function canvasFromImage(img) {
    const c = makeCanvas(img.naturalWidth, img.naturalHeight);
    c.getContext("2d").drawImage(img, 0, 0);
    return c;
  }

  function mimeFor(format) {
    return format === "jpeg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png";
  }

  function extFor(format) {
    return format === "jpeg" ? "jpg" : format === "webp" ? "webp" : "png";
  }

  function exportCanvas(canvas, format, quality) {
    return canvas.toDataURL(mimeFor(format), format === "png" ? undefined : quality);
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function scaleCanvas(sourceCanvas, scale) {
    if (scale === 1) return sourceCanvas;
    const c = makeCanvas(sourceCanvas.width * scale, sourceCanvas.height * scale);
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sourceCanvas, 0, 0, c.width, c.height);
    return c;
  }

  /* ---------------------------------------------------------
     Tool registration
  --------------------------------------------------------- */
  function registerTool(id, api) {
    state.tools[id] = api;
  }

  function getState() { return state; }

  function setImage(img, fileName) {
    state.image = img;
    state.fileBaseName = stripExt(fileName || "image");

    const bar = $("#imageBar");
    const zone = $("#uploadZone");
    const workspace = $("#workspace");
    $("#imageThumb").src = img.src;
    $("#imageName").textContent = fileName || "image";
    $("#imageDim").textContent = img.naturalWidth + " × " + img.naturalHeight + " px";
    bar.hidden = false;
    zone.hidden = true;
    workspace.hidden = false;

    Object.keys(state.tools).forEach((id) => {
      const tool = state.tools[id];
      if (tool.onImageChange) tool.onImageChange(img);
    });
    activateTool(state.activeTool);
  }

  /* ---------------------------------------------------------
     Navigation
  --------------------------------------------------------- */
  function activateTool(id) {
    state.activeTool = id;
    $all(".nav-item").forEach((btn) => btn.classList.toggle("active", btn.dataset.tool === id));
    $all(".panel").forEach((p) => p.classList.toggle("active", p.id === "panel-" + id));
    const tool = state.tools[id];
    if (tool && tool.onActivate) tool.onActivate(state.image);
  }

  function initNav() {
    $all(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => activateTool(btn.dataset.tool));
    });
  }

  /* ---------------------------------------------------------
     Upload wiring
  --------------------------------------------------------- */
  function initUpload() {
    const dropcard = $("#dropcard");
    const fileInput = $("#fileInput");
    const changeBtn = $("#changeImageBtn");

    function handleFiles(fileList) {
      const file = fileList && fileList[0];
      if (!file || !file.type.startsWith("image/")) return;
      loadImageFile(file).then(({ img }) => setImage(img, file.name)).catch(() => {});
    }

    dropcard.addEventListener("click", () => fileInput.click());
    dropcard.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") fileInput.click(); });
    fileInput.addEventListener("change", (e) => handleFiles(e.target.files));

    ["dragover", "dragenter"].forEach((evt) =>
      dropcard.addEventListener(evt, (e) => { e.preventDefault(); dropcard.style.borderColor = "var(--primary)"; })
    );
    ["dragleave", "drop"].forEach((evt) =>
      dropcard.addEventListener(evt, (e) => { e.preventDefault(); dropcard.style.borderColor = ""; })
    );
    dropcard.addEventListener("drop", (e) => handleFiles(e.dataTransfer.files));

    changeBtn.addEventListener("click", () => {
      fileInput.value = "";
      fileInput.click();
    });
  }

  /* ---------------------------------------------------------
     Profile modal
  --------------------------------------------------------- */
  function initProfileModal() {
    const overlay = $("#profileOverlay");
    const openBtn = $("#profileBtn");
    const closeBtn = $("#profileClose");
    const img = $("#devAvatarImg");
    const fallback = $("#devAvatarFallback");

    img.addEventListener("error", () => { img.style.display = "none"; });
    img.addEventListener("load", () => { fallback.style.display = "none"; });

    openBtn.addEventListener("click", () => { overlay.hidden = false; });
    closeBtn.addEventListener("click", () => { overlay.hidden = true; });
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.hidden = true; });
  }

  /* ---------------------------------------------------------
     Shared Download Modal
     items: [{ label, getCanvas: () => canvas }]
     opts: { allowScale: bool (default true), defaultFormat }
  --------------------------------------------------------- */
  function openDownloadModal(items, opts) {
    opts = opts || {};
    const allowScale = opts.allowScale !== false;
    const overlay = $("#downloadOverlay");
    const body = $("#downloadModalBody");
    const closeBtn = $("#downloadClose");

    let format = opts.defaultFormat || "png";
    let quality = 0.9;
    let scale = 1;

    function render() {
      const multi = items.length > 1;
      body.innerHTML = `
        ${multi ? `
        <div class="dl-section">
          <div class="section-title">Pieces (${items.length})</div>
          <div class="dl-item-list">
            ${items.map((it, i) => `
              <div class="dl-item">
                <img src="${it.getCanvas().toDataURL('image/png')}" alt="">
                <span>${it.label}</span>
              </div>
            `).join("")}
          </div>
        </div>` : `
        <div class="dl-section">
          <div class="stage" style="max-width:220px;margin:0 auto 4px;">
            <img src="${items[0].getCanvas().toDataURL('image/png')}" alt="">
          </div>
        </div>`}

        <div class="dl-section">
          <div class="section-title">Format</div>
          <div class="segmented" id="dlFormatSeg">
            <button data-fmt="png" class="${format === 'png' ? 'active' : ''}">PNG</button>
            <button data-fmt="jpeg" class="${format === 'jpeg' ? 'active' : ''}">JPEG</button>
            <button data-fmt="webp" class="${format === 'webp' ? 'active' : ''}">WEBP</button>
          </div>
        </div>

        ${format !== "png" ? `
        <div class="dl-section">
          <div class="field-row">
            <span class="field-label">Quality</span>
            <span class="field-value" id="dlQualityVal">${Math.round(quality * 100)}%</span>
          </div>
          <input type="range" id="dlQuality" min="10" max="100" value="${Math.round(quality * 100)}">
        </div>` : ""}

        ${allowScale ? `
        <div class="dl-section">
          <div class="section-title">Resolution</div>
          <div class="segmented" id="dlScaleSeg">
            <button data-scale="1" class="${scale===1?'active':''}">100%</button>
            <button data-scale="0.75" class="${scale===0.75?'active':''}">75%</button>
            <button data-scale="0.5" class="${scale===0.5?'active':''}">50%</button>
            <button data-scale="0.25" class="${scale===0.25?'active':''}">25%</button>
          </div>
        </div>` : ""}

        <div class="dl-estimate" id="dlEstimate"></div>

        <button class="btn btn-primary" id="dlConfirmBtn" style="margin-top:14px;">
          ${multi ? "Download all (.zip)" : "Download"}
        </button>
        ${multi ? `<button class="btn btn-ghost" id="dlEachBtn" style="margin-top:8px;">Download one by one</button>` : ""}
      `;

      $all("#dlFormatSeg button", body).forEach((b) =>
        b.addEventListener("click", () => { format = b.dataset.fmt; render(); })
      );
      const scaleSeg = $("#dlScaleSeg", body);
      if (scaleSeg) {
        $all("button", scaleSeg).forEach((b) =>
          b.addEventListener("click", () => { scale = parseFloat(b.dataset.scale); render(); })
        );
      }
      const qSlider = $("#dlQuality", body);
      if (qSlider) {
        qSlider.addEventListener("input", () => {
          quality = qSlider.value / 100;
          $("#dlQualityVal", body).textContent = qSlider.value + "%";
          updateEstimate();
        });
      }
      updateEstimate();

      $("#dlConfirmBtn", body).addEventListener("click", () => confirmDownload(multi));
      const eachBtn = $("#dlEachBtn", body);
      if (eachBtn) eachBtn.addEventListener("click", () => downloadEach());
    }

    function currentExportsSample() {
      const c = scaleCanvas(items[0].getCanvas(), scale);
      return exportCanvas(c, format, quality);
    }

    function updateEstimate() {
      const sample = currentExportsSample();
      const bytes = estimateDataUrlBytes(sample);
      const est = $("#dlEstimate", body);
      if (est) est.textContent = (items.length > 1 ? "~" + formatBytes(bytes) + " per piece" : "~" + formatBytes(bytes));
    }

    function downloadEach() {
      items.forEach((it, i) => {
        const c = scaleCanvas(it.getCanvas(), scale);
        const dataUrl = exportCanvas(c, format, quality);
        setTimeout(() => downloadDataUrl(dataUrl, state.fileBaseName + "-" + (i + 1) + "." + extFor(format)), i * 220);
      });
    }

    function confirmDownload(multi) {
      const btn = $("#dlConfirmBtn", body);
      if (!multi) {
        const c = scaleCanvas(items[0].getCanvas(), scale);
        const dataUrl = exportCanvas(c, format, quality);
        downloadDataUrl(dataUrl, state.fileBaseName + "-snapkit." + extFor(format));
        overlay.hidden = true;
        return;
      }
      btn.disabled = true;
      btn.textContent = "Zipping…";
      const zip = new JSZip();
      items.forEach((it, i) => {
        const c = scaleCanvas(it.getCanvas(), scale);
        const dataUrl = exportCanvas(c, format, quality);
        zip.file(state.fileBaseName + "-" + (i + 1) + "." + extFor(format), dataUrl.split(",")[1], { base64: true });
      });
      zip.generateAsync({ type: "blob" }).then((blob) => {
        const url = URL.createObjectURL(blob);
        downloadDataUrl(url, state.fileBaseName + "-pieces.zip");
        URL.revokeObjectURL(url);
        btn.disabled = false;
        btn.textContent = "Download all (.zip)";
        overlay.hidden = true;
      });
    }

    render();
    overlay.hidden = false;
    closeBtn.onclick = () => { overlay.hidden = true; };
    overlay.onclick = (e) => { if (e.target === overlay) overlay.hidden = true; };
  }

  /* ---------------------------------------------------------
     Init
  --------------------------------------------------------- */
  function init() {
    initNav();
    initUpload();
    initProfileModal();
  }

  document.addEventListener("DOMContentLoaded", init);

  return {
    registerTool,
    getState,
    setImage,
    activateTool,
    $, $all, clamp,
    formatBytes, estimateDataUrlBytes,
    loadImageFile, makeCanvas, canvasFromImage,
    mimeFor, extFor, exportCanvas, downloadDataUrl, scaleCanvas,
    openDownloadModal,
  };
})();
