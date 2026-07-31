/* ===========================================================
   CUTATOO — editor.js
   The editing screen: canvas, zoom/pan, background-tool panel
   AND layer-tool panel host, unified undo/redo, compare, autosave.
=========================================================== */
window.CutatooEditor = (function () {
  "use strict";
  const S = window.Cutatoo;
  const DB = window.CutatooDB;
  const P = window.CutatooPipeline;
  const L = window.CutatooLayers;

  let currentProject = null;
  let pipeline = null;
  let activeTool = null;      // background-tool object (Filters/Crop/etc) OR null
  let activeToolApi = null;
  let activeLayerTool = null; // layer-tool object (Text/Shapes/Draw/Image/Layers) OR null
  let activeLayerApi = null;
  let currentParams = null;
  let dirty = false;
  let autosaveTimer = null;

  // Zoom is expressed relative to "fit to screen" = 100%. Min 100%, max 400%.
  let fitZoom = 1;
  let zoom = 1, panX = 0, panY = 0;
  const pointers = new Map();
  let pinchStartDist = 0, pinchStartZoom = 1;

  function setCanvasImage(canvas) {
    const target = S.$("#editorCanvas");
    target.width = canvas.width;
    target.height = canvas.height;
    target.getContext("2d").drawImage(canvas, 0, 0);
    S.$("#editorDimChip").textContent = canvas.width + "×" + canvas.height;
    syncLayerCanvasSize(canvas.width, canvas.height);
  }

  function syncLayerCanvasSize(w, h) {
    if (!L.getCanvas()) return;
    if (L.getCanvas().width !== w || L.getCanvas().height !== h) L.resize(w, h);
  }

  function clampZoom(z) {
    return Math.min(fitZoom * 4, Math.max(fitZoom, z));
  }

  function applyTransform() {
    S.$("#canvasInner").style.transform = `translate(${panX}px,${panY}px) scale(${zoom})`;
    S.$("#zoomReadout").textContent = Math.round((zoom / fitZoom) * 100) + "%";
    updateMinimap();
  }

  function fitToScreen() {
    const stage = S.$("#canvasStage");
    const canvas = S.$("#editorCanvas");
    const rect = stage.getBoundingClientRect();
    const scaleX = (rect.width * 0.92) / canvas.width;
    const scaleY = (rect.height * 0.92) / canvas.height;
    fitZoom = Math.min(scaleX, scaleY, 1.2);
    zoom = fitZoom;
    panX = 0; panY = 0;
    applyTransform();
  }

  function resetZoom() {
    zoom = fitZoom; panX = 0; panY = 0;
    applyTransform();
  }

  function updateMinimap() {
    const wrap = S.$("#zoomMinimap");
    if (!wrap) return;
    const enabled = window.CutatooSettings ? window.CutatooSettings.get().showMinimap : true;
    if (!enabled || zoom <= fitZoom + 0.002) { wrap.hidden = true; return; }
    wrap.hidden = false;
    const stageRect = S.$("#canvasStage").getBoundingClientRect();
    const innerRect = S.$("#canvasInner").getBoundingClientRect();
    if (innerRect.width === 0 || innerRect.height === 0) return;
    const visLeft = Math.max(0, (stageRect.left - innerRect.left) / innerRect.width);
    const visTop = Math.max(0, (stageRect.top - innerRect.top) / innerRect.height);
    const visRight = Math.min(1, (stageRect.right - innerRect.left) / innerRect.width);
    const visBottom = Math.min(1, (stageRect.bottom - innerRect.top) / innerRect.height);
    const rectEl = S.$("#zoomMinimapRect");
    rectEl.style.left = visLeft * 100 + "%";
    rectEl.style.top = visTop * 100 + "%";
    rectEl.style.width = Math.max(4, (visRight - visLeft) * 100) + "%";
    rectEl.style.height = Math.max(4, (visBottom - visTop) * 100) + "%";
  }

  function refreshMinimapImage() {
    const img = S.$("#zoomMinimapImg");
    if (!img) return;
    const composite = L.renderComposite(pipeline.getPreview());
    const t = document.createElement("canvas");
    const maxDim = 80;
    const scale = Math.min(1, maxDim / Math.max(composite.width, composite.height));
    t.width = Math.max(1, composite.width * scale);
    t.height = Math.max(1, composite.height * scale);
    t.getContext("2d").drawImage(composite, 0, 0, t.width, t.height);
    img.src = t.toDataURL("image/jpeg", 0.7);
  }

  function wireZoomPan() {
    const stage = S.$("#canvasStage");
    stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".crop-handle") || e.target.closest(".crop-box")) return;
      if (isLayerCanvasInteractive()) return; // let Fabric handle its own gestures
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
        if (pinchStartDist > 0) zoom = clampZoom(pinchStartZoom * (dist / pinchStartDist));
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
      zoom = clampZoom(zoom + delta * zoom);
      applyTransform();
    }, { passive: false });

    S.$("#zoomFitBtn").addEventListener("click", fitToScreen);
    S.$("#zoomReadout").addEventListener("click", resetZoom);

    const compareBtn = S.$("#compareBtn");
    function showOriginal() {
      setCanvasImage(pipeline.getOriginal());
      setLayerCanvasVisible(false);
      S.$("#compareBadge").hidden = false;
    }
    function showEdited() {
      setCanvasImage(pipeline.getPreview());
      setLayerCanvasVisible(true);
      S.$("#compareBadge").hidden = true;
    }
    compareBtn.addEventListener("pointerdown", showOriginal);
    ["pointerup", "pointerleave", "pointercancel"].forEach((evt) => compareBtn.addEventListener(evt, showEdited));
  }

  function setLayerCanvasVisible(visible) {
    const el = document.querySelector(".canvas-container");
    if (el) el.style.opacity = visible ? "1" : "0";
  }

  function isLayerCanvasInteractive() {
    const el = document.querySelector(".canvas-container");
    return el && el.style.pointerEvents === "auto";
  }
  function setLayerCanvasInteractive(interactive) {
    const el = document.querySelector(".canvas-container");
    if (el) el.style.pointerEvents = interactive ? "auto" : "none";
  }

  /* ---------------------------------------------------------
     Toolbar (background tools + layer tools, combined)
  --------------------------------------------------------- */
  function renderToolbar() {
    const toolbar = S.$("#editorToolbar");
    const bgTools = P.getToolList().map((t) => ({ t, kind: "bg" }));
    const layerTools = L.getLayerToolList().map((t) => ({ t, kind: "layer" }));
    const all = bgTools.concat(layerTools);
    toolbar.innerHTML = all.map(({ t, kind }) => `
      <button class="tool-btn" data-tool="${t.id}" data-kind="${kind}">${t.icon}<span>${t.label}</span></button>
    `).join("");
    S.$all(".tool-btn", toolbar).forEach((btn) => {
      btn.addEventListener("click", () => {
        const isSameOpen = (activeTool && activeTool.id === btn.dataset.tool) || (activeLayerTool && activeLayerTool.id === btn.dataset.tool);
        if (isSameOpen) { closeAnyPanel(); return; }
        closeAnyPanel();
        S.$all(".tool-btn", toolbar).forEach((b) => b.classList.toggle("active", b === btn));
        if (btn.dataset.kind === "bg") openBgTool(btn.dataset.tool);
        else openLayerTool(btn.dataset.tool);
      });
    });
  }

  function closeAnyPanel() {
    if (activeTool) cancelBgTool();
    if (activeLayerTool) closeLayerTool();
  }

  /* ---------- Background raster tools (Filters/Crop/Resize/Rotate/Border) ---------- */
  function openBgTool(toolId) {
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
        if (!activeTool.skipLivePreview) setCanvasImage(activeTool.apply(preCanvas, newParams));
      },
    };
    try { activeTool.renderPanel(body, currentParams, activeToolApi); }
    catch (e) {
      console.error("Cutatoo: tool panel failed to render", toolId, e);
      body.innerHTML = `<div class="empty-state"><div class="es-title">This tool hit a snag</div><div class="es-sub">Try closing and reopening it.</div></div>`;
    }
  }

  function applyBgTool() {
    if (!activeTool) return;
    const tool = activeTool, params = currentParams;
    L.pushBgCommand(
      "Apply " + tool.label,
      () => { pipeline.addOp({ id: S.uid(), type: tool.id, params }); renderFromPipeline(true); },
      () => { pipeline.undo(); renderFromPipeline(true); }
    );
    markDirty();
    closeBgToolPanel();
    updateHistButtons();
  }

  function cancelBgTool() {
    closeBgToolPanel();
    renderFromPipeline(false);
  }

  function closeBgToolPanel() {
    if (activeTool && activeTool.cleanup) activeTool.cleanup(activeToolApi);
    S.$("#toolPanel").hidden = true;
    S.$all(".tool-btn").forEach((b) => b.classList.remove("active"));
    activeTool = null;
    activeToolApi = null;
  }

  /* ---------- Layer tools (Text/Shapes/Draw/Image/Layers panel) ---------- */
  function openLayerTool(toolId) {
    activeLayerTool = L.getLayerTool(toolId);
    if (!activeLayerTool) return;
    S.$("#toolPanelTitle").textContent = activeLayerTool.label;
    const body = S.$("#toolPanelBody");
    body.innerHTML = "";
    S.$("#toolPanel").hidden = false;
    setLayerCanvasInteractive(true);

    activeLayerApi = {};
    try { activeLayerTool.onOpen(body, activeLayerApi); }
    catch (e) {
      console.error("Cutatoo: layer tool failed to render", toolId, e);
      body.innerHTML = `<div class="empty-state"><div class="es-title">This tool hit a snag</div><div class="es-sub">Try closing and reopening it.</div></div>`;
    }
    L.onChange(() => { refreshMinimapImage(); markDirty(); updateHistButtons(); if (activeLayerApi && activeLayerApi._layersRepaint) activeLayerApi._layersRepaint(); });
  }

  function closeLayerTool() {
    if (activeLayerTool && activeLayerTool.onClose) activeLayerTool.onClose(activeLayerApi);
    setLayerCanvasInteractive(false);
    S.$("#toolPanel").hidden = true;
    S.$all(".tool-btn").forEach((b) => b.classList.remove("active"));
    activeLayerTool = null;
    activeLayerApi = null;
  }

  /* ---------------------------------------------------------
     History (unified — see layers.js command stack)
  --------------------------------------------------------- */
  function updateHistButtons() {
    S.$("#undoBtn").disabled = !L.canUndo();
    S.$("#redoBtn").disabled = !L.canRedo();
  }

  function renderFromPipeline(refit) {
    setCanvasImage(pipeline.getPreview());
    if (refit) fitToScreen(); else updateMinimap();
    refreshMinimapImage();
  }

  /* ---------------------------------------------------------
     Save / autosave
  --------------------------------------------------------- */
  function markDirty() {
    dirty = true;
    updateSavedChip("Unsaved");
    scheduleAutosave();
  }

  function scheduleAutosave() {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => { saveProject(); }, 900);
  }

  function updateSavedChip(label) {
    const chip = S.$("#editorSavedChip");
    const isUnsaved = label === "Unsaved" || label === "Saving…";
    chip.classList.toggle("unsaved", isUnsaved);
    chip.innerHTML = `<span class="dot"></span>${label}`;
  }

  async function saveProject() {
    if (autosaveTimer) { clearTimeout(autosaveTimer); autosaveTimer = null; }
    updateSavedChip("Saving…");
    try {
      currentProject.ops = pipeline.getOps();
      currentProject.layersJSON = L.toJSON();
      currentProject.name = S.$("#editorTitleInput").value.trim() || currentProject.name;
      currentProject.updatedAt = Date.now();

      const composite = L.renderComposite(pipeline.getPreview());
      const thumbCanvas = document.createElement("canvas");
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(composite.width, composite.height));
      thumbCanvas.width = Math.max(1, composite.width * scale);
      thumbCanvas.height = Math.max(1, composite.height * scale);
      thumbCanvas.getContext("2d").drawImage(composite, 0, 0, thumbCanvas.width, thumbCanvas.height);
      const q = window.CutatooSettings ? window.CutatooSettings.thumbnailQualityValue() : 0.75;
      currentProject.thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", q);

      await DB.saveProject(currentProject);
      dirty = false;
      updateSavedChip("Saved");
    } catch (e) {
      console.error("Cutatoo: autosave failed", e);
      updateSavedChip("Unsaved");
    }
  }

  /* ---------------------------------------------------------
     Open / close
  --------------------------------------------------------- */
  async function open(projectId) {
    const all = S.getState().projects;
    currentProject = all.find((p) => p.id === projectId) || (await DB.getProject(projectId));
    if (!currentProject) return;

    try {
      const img = await S.blobToImage(currentProject.originalBlob);
      const baseCanvas = document.createElement("canvas");
      baseCanvas.width = img.naturalWidth;
      baseCanvas.height = img.naturalHeight;
      baseCanvas.getContext("2d").drawImage(img, 0, 0);

      pipeline = P.createInstance(baseCanvas);
      if (currentProject.ops && currentProject.ops.length) {
        try { pipeline.loadOps(currentProject.ops); }
        catch (opErr) {
          console.error("Cutatoo: some edits failed to load, showing the original image instead", opErr);
          pipeline.loadOps([]);
        }
      }

      dirty = false;
      zoom = 1; panX = 0; panY = 0;

      S.$("#editor").hidden = false;
      S.$("#editorTitleInput").value = currentProject.name;
      updateSavedChip("Saved");

      const preview = pipeline.getPreview();
      L.init(preview.width, preview.height);
      setLayerCanvasInteractive(false);
      setLayerCanvasVisible(true);
      if (currentProject.layersJSON) {
        try { L.loadJSON(currentProject.layersJSON, () => refreshMinimapImage()); }
        catch (layerErr) { console.error("Cutatoo: layers failed to load", layerErr); }
      }

      renderToolbar();
      renderFromPipeline(true);
      updateHistButtons();
    } catch (e) {
      console.error("Cutatoo: failed to open project", e);
      currentProject = null;
      await S.showConfirm("Couldn't open this project", "The image data may be missing or corrupted.", "OK");
    }
  }

  function close() {
    S.$("#editor").hidden = true;
    closeAnyPanel();
    S.refreshCurrentPage();
  }

  function getExportContext() {
    return {
      project: currentProject,
      getFinalCanvas: () => L.renderComposite(pipeline.getPreview()),
      getOriginalCanvas: () => pipeline.getOriginal(),
    };
  }

  function init() {
    wireZoomPan();
    S.$("#undoBtn").addEventListener("click", () => { L.undo(); renderFromPipeline(true); updateHistButtons(); markDirty(); if (activeLayerApi && activeLayerApi._layersRepaint) activeLayerApi._layersRepaint(); });
    S.$("#redoBtn").addEventListener("click", () => { L.redo(); renderFromPipeline(true); updateHistButtons(); markDirty(); if (activeLayerApi && activeLayerApi._layersRepaint) activeLayerApi._layersRepaint(); });
    S.$("#toolCancelBtn").addEventListener("click", () => { if (activeTool) cancelBgTool(); else closeLayerTool(); });
    S.$("#toolApplyBtn").addEventListener("click", () => { if (activeTool) applyBgTool(); else closeLayerTool(); });
    S.$("#editorTitleInput").addEventListener("input", markDirty);
    S.$("#editorTitleInput").addEventListener("blur", () => saveProject());
    S.$("#editorBackBtn").addEventListener("click", async () => { await saveProject(); close(); });
    S.$("#editorShareBtn").addEventListener("click", () => window.CutatooExport.openShareSheet(getExportContext()));
  }

  document.addEventListener("DOMContentLoaded", init);

  return { open, close, getExportContext, saveProject };
})();
