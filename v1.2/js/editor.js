/* ===========================================================
   CUTATOO — editor.js
   The editing screen: canvas, zoom/pan, tool panel host,
   undo/redo, compare, save.
=========================================================== */
window.CutatooEditor = (function () {
  "use strict";
  const S = window.Cutatoo;
  const DB = window.CutatooDB;
  const P = window.CutatooPipeline;

  let currentProject = null;
  let pipeline = null;
  let activeTool = null;
  let activeToolApi = null;
  let currentParams = null;
  let dirty = false;

  let zoom = 1, panX = 0, panY = 0;
  const pointers = new Map();
  let pinchStartDist = 0, pinchStartZoom = 1;

  function setCanvasImage(canvas) {
    const target = S.$("#editorCanvas");
    target.width = canvas.width;
    target.height = canvas.height;
    target.getContext("2d").drawImage(canvas, 0, 0);
    S.$("#editorDimChip").textContent = canvas.width + "×" + canvas.height;
  }

  function applyTransform() {
    S.$("#canvasInner").style.transform = `translate(${panX}px,${panY}px) scale(${zoom})`;
    S.$("#zoomReadout").textContent = Math.round(zoom * 100) + "%";
  }

  function fitToScreen() {
    const stage = S.$("#canvasStage");
    const canvas = S.$("#editorCanvas");
    const rect = stage.getBoundingClientRect();
    const scaleX = (rect.width * 0.92) / canvas.width;
    const scaleY = (rect.height * 0.92) / canvas.height;
    zoom = Math.min(scaleX, scaleY, 1.2);
    panX = 0; panY = 0;
    applyTransform();
  }

  function wireZoomPan() {
    const stage = S.$("#canvasStage");
    stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".crop-handle") || e.target.closest(".crop-box")) return;
      stage.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const pts = [...pointers.values()];
        pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchStartZoom = zoom;
      }
    });
    stage.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      const cur = { x: e.clientX, y: e.clientY };
      if (pointers.size === 2) {
        pointers.set(e.pointerId, cur);
        const pts = [...pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchStartDist > 0) zoom = Math.min(6, Math.max(0.15, pinchStartZoom * (dist / pinchStartDist)));
        applyTransform();
        return;
      }
      if (pointers.size === 1) {
        panX += cur.x - prev.x;
        panY += cur.y - prev.y;
        applyTransform();
      }
      pointers.set(e.pointerId, cur);
    });
    function endPointer(e) { pointers.delete(e.pointerId); }
    stage.addEventListener("pointerup", endPointer);
    stage.addEventListener("pointercancel", endPointer);
    stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0015;
      zoom = Math.min(6, Math.max(0.15, zoom + delta * zoom));
      applyTransform();
    }, { passive: false });

    S.$("#zoomFitBtn").addEventListener("click", fitToScreen);

    const compareBtn = S.$("#compareBtn");
    function showOriginal() { setCanvasImage(pipeline.getOriginal()); S.$("#compareBadge").hidden = false; }
    function showEdited() { setCanvasImage(pipeline.getPreview()); S.$("#compareBadge").hidden = true; }
    compareBtn.addEventListener("pointerdown", showOriginal);
    ["pointerup", "pointerleave", "pointercancel"].forEach((evt) => compareBtn.addEventListener(evt, showEdited));
  }

  /* ---------------------------------------------------------
     Toolbar + tool panel
  --------------------------------------------------------- */
  function renderToolbar() {
    const toolbar = S.$("#editorToolbar");
    toolbar.innerHTML = P.getToolList().map((t) => `
      <button class="tool-btn" data-tool="${t.id}">${t.icon}<span>${t.label}</span></button>
    `).join("");
    S.$all(".tool-btn", toolbar).forEach((btn) => {
      btn.addEventListener("click", () => {
        if (activeTool && activeTool.id === btn.dataset.tool) { cancelTool(); return; }
        if (activeTool) cancelTool();
        S.$all(".tool-btn", toolbar).forEach((b) => b.classList.toggle("active", b === btn));
        openTool(btn.dataset.tool);
      });
    });
  }

  function openTool(toolId) {
    activeTool = P.getTool(toolId);
    if (!activeTool) return;
    const preCanvas = pipeline.getPreCanvasForNewOp();
    currentParams = activeTool.defaultParams(preCanvas);

    S.$("#toolPanelTitle").textContent = activeTool.label;
    const body = S.$("#toolPanelBody");
    body.innerHTML = "";
    S.$("#toolPanel").hidden = false;

    activeToolApi = {
      sourceCanvas: preCanvas,
      overlayHost: S.$("#toolCanvasOverlay"),
      onChange(newParams) {
        currentParams = newParams;
        if (!activeTool.skipLivePreview) {
          setCanvasImage(activeTool.apply(preCanvas, newParams));
        }
      },
    };
    activeTool.renderPanel(body, currentParams, activeToolApi);
  }

  function closeToolPanel() {
    if (activeTool && activeTool.cleanup) activeTool.cleanup(activeToolApi);
    S.$("#toolPanel").hidden = true;
    S.$all(".tool-btn").forEach((b) => b.classList.remove("active"));
    activeTool = null;
    activeToolApi = null;
  }

  function applyTool() {
    if (!activeTool) return;
    pipeline.addOp({ id: S.uid(), type: activeTool.id, params: currentParams });
    markDirty();
    closeToolPanel();
    renderFromPipeline(true);
    updateHistButtons();
  }

  function cancelTool() {
    closeToolPanel();
    renderFromPipeline(false);
  }

  /* ---------------------------------------------------------
     History
  --------------------------------------------------------- */
  function updateHistButtons() {
    S.$("#undoBtn").disabled = !pipeline.canUndo();
    S.$("#redoBtn").disabled = !pipeline.canRedo();
  }

  function renderFromPipeline(refit) {
    setCanvasImage(pipeline.getPreview());
    if (refit) fitToScreen();
  }

  /* ---------------------------------------------------------
     Save / dirty state
  --------------------------------------------------------- */
  function markDirty() {
    dirty = true;
    updateSavedChip();
  }

  function updateSavedChip() {
    const chip = S.$("#editorSavedChip");
    chip.classList.toggle("unsaved", dirty);
    chip.innerHTML = `<span class="dot"></span>${dirty ? "Unsaved" : "Saved"}`;
  }

  async function saveProject() {
    currentProject.ops = pipeline.getOps();
    currentProject.name = S.$("#editorTitleInput").value.trim() || currentProject.name;
    currentProject.updatedAt = Date.now();

    const preview = pipeline.getPreview();
    const thumbCanvas = document.createElement("canvas");
    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(preview.width, preview.height));
    thumbCanvas.width = Math.max(1, preview.width * scale);
    thumbCanvas.height = Math.max(1, preview.height * scale);
    thumbCanvas.getContext("2d").drawImage(preview, 0, 0, thumbCanvas.width, thumbCanvas.height);
    currentProject.thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", 0.75);

    await DB.saveProject(currentProject);
    dirty = false;
    updateSavedChip();
  }

  /* ---------------------------------------------------------
     Open / close
  --------------------------------------------------------- */
  async function open(projectId) {
    const all = S.getState().projects;
    currentProject = all.find((p) => p.id === projectId) || (await DB.getProject(projectId));
    if (!currentProject) return;

    const img = await S.blobToImage(currentProject.originalBlob);
    const baseCanvas = document.createElement("canvas");
    baseCanvas.width = img.naturalWidth;
    baseCanvas.height = img.naturalHeight;
    baseCanvas.getContext("2d").drawImage(img, 0, 0);

    pipeline = P.createInstance(baseCanvas);
    if (currentProject.ops && currentProject.ops.length) pipeline.loadOps(currentProject.ops);

    dirty = false;
    zoom = 1; panX = 0; panY = 0;

    S.$("#editor").hidden = false;
    S.$("#editorTitleInput").value = currentProject.name;
    updateSavedChip();
    renderToolbar();
    renderFromPipeline(true);
    updateHistButtons();
  }

  function close() {
    S.$("#editor").hidden = true;
    if (activeTool) closeToolPanel();
    S.refreshCurrentPage();
  }

  function getExportContext() {
    return {
      project: currentProject,
      getFinalCanvas: () => pipeline.getPreview(),
      getOriginalCanvas: () => pipeline.getOriginal(),
    };
  }

  function init() {
    wireZoomPan();
    S.$("#undoBtn").addEventListener("click", () => { pipeline.undo(); renderFromPipeline(true); updateHistButtons(); markDirty(); });
    S.$("#redoBtn").addEventListener("click", () => { pipeline.redo(); renderFromPipeline(true); updateHistButtons(); markDirty(); });
    S.$("#toolCancelBtn").addEventListener("click", cancelTool);
    S.$("#toolApplyBtn").addEventListener("click", applyTool);
    S.$("#editorTitleInput").addEventListener("input", markDirty);
    S.$("#editorSaveBtn").addEventListener("click", saveProject);
    S.$("#editorBackBtn").addEventListener("click", async () => { await saveProject(); close(); });
    S.$("#editorShareBtn").addEventListener("click", () => window.CutatooExport.openShareSheet(getExportContext()));
  }

  document.addEventListener("DOMContentLoaded", init);

  return { open, close, getExportContext, saveProject };
})();
