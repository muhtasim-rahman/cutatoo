/* ===========================================================
   CUTATOO — layers.js
   Fabric.js-backed layer system, overlaid on top of the raster
   background pipeline. Also owns the UNIFIED undo/redo stack
   that both background ops (Filters/Crop/etc) and layer changes
   (shapes/text/images/drawing) push into, so Undo/Redo in the
   top bar works consistently across both systems.
=========================================================== */
window.CutatooLayers = (function () {
  "use strict";
  const S = window.Cutatoo;

  let fCanvas = null;
  let onChangeCb = null; // called after any committed layer change (editor hooks in to re-enable buttons etc)

  let commandStack = [];
  let redoStack = [];
  let typeCounters = {};

  const layerTools = {};
  const layerToolOrder = [];
  function registerLayerTool(id, api) { layerTools[id] = api; layerToolOrder.push(id); }
  function getLayerToolList() { return layerToolOrder.map((id) => layerTools[id]); }
  function getLayerTool(id) { return layerTools[id]; }

  const BLEND_MODES = [
    { v: "source-over", label: "Normal" },
    { v: "multiply", label: "Multiply" },
    { v: "screen", label: "Screen" },
    { v: "overlay", label: "Overlay" },
    { v: "darken", label: "Darken" },
    { v: "lighten", label: "Lighten" },
    { v: "soft-light", label: "Soft Light" },
    { v: "hard-light", label: "Hard Light" },
  ];

  /* ---------------------------------------------------------
     Setup / resize
  --------------------------------------------------------- */
  function init(width, height) {
    const el = document.getElementById("layerCanvas");
    if (fCanvas) { fCanvas.dispose(); }
    fCanvas = new fabric.Canvas(el, {
      selection: true,
      preserveObjectStacking: true,
      backgroundColor: "transparent",
    });
    fCanvas.setWidth(width);
    fCanvas.setHeight(height);
    commandStack = [];
    redoStack = [];
    typeCounters = {};
    fCanvas.on("object:modified", () => notifyChange());
  }

  function resize(width, height) {
    if (!fCanvas) return;
    fCanvas.setWidth(width);
    fCanvas.setHeight(height);
    fCanvas.renderAll();
  }

  function getCanvas() { return fCanvas; }

  function onChange(cb) { onChangeCb = cb; }
  function notifyChange() { if (onChangeCb) onChangeCb(); }

  /* ---------------------------------------------------------
     Unified undo/redo command stack
     Background-pipeline ops and layer changes both push commands
     here through wrapper helpers, so one Undo/Redo pair covers both.
  --------------------------------------------------------- */
  function pushCommand(cmd) {
    commandStack.push(cmd);
    redoStack = [];
    notifyChange();
  }

  function canUndo() { return commandStack.length > 0; }
  function canRedo() { return redoStack.length > 0; }

  function undo() {
    if (!canUndo()) return;
    const cmd = commandStack.pop();
    cmd.undo();
    redoStack.push(cmd);
    notifyChange();
  }

  function redo() {
    if (!canRedo()) return;
    const cmd = redoStack.pop();
    cmd.redo();
    commandStack.push(cmd);
    notifyChange();
  }

  // Background-pipeline ops route through here so they share the same stack.
  function pushBgCommand(label, doFn, undoFn) {
    doFn();
    pushCommand({ label, kind: "bg", undo: undoFn, redo: doFn });
  }

  // Layer changes capture a before/after JSON snapshot of the fabric canvas.
  function withLayerCommand(label, mutateFn) {
    const before = fCanvas.toJSON(["name", "locked", "cutatooType"]);
    mutateFn();
    fCanvas.renderAll();
    const after = fCanvas.toJSON(["name", "locked", "cutatooType"]);
    pushCommand({
      label, kind: "layer",
      undo: () => fCanvas.loadFromJSON(before, () => { fCanvas.renderAll(); notifyChange(); }),
      redo: () => fCanvas.loadFromJSON(after, () => { fCanvas.renderAll(); notifyChange(); }),
    });
  }

  /* ---------------------------------------------------------
     Layer CRUD
  --------------------------------------------------------- */
  function nextName(type) {
    typeCounters[type] = (typeCounters[type] || 0) + 1;
    return type.charAt(0).toUpperCase() + type.slice(1) + " " + typeCounters[type];
  }

  function addObject(obj, type, label) {
    obj.name = nextName(type);
    obj.cutatooType = type;
    withLayerCommand(label || ("Add " + type), () => {
      fCanvas.add(obj);
      fCanvas.setActiveObject(obj);
    });
    return obj;
  }

  function removeSelected() {
    const obj = fCanvas.getActiveObject();
    if (!obj) return;
    withLayerCommand("Delete " + (obj.name || "layer"), () => {
      fCanvas.remove(obj);
      fCanvas.discardActiveObject();
    });
  }

  function duplicateSelected() {
    const obj = fCanvas.getActiveObject();
    if (!obj) return;
    obj.clone((clone) => {
      withLayerCommand("Duplicate " + (obj.name || "layer"), () => {
        clone.set({ left: (obj.left || 0) + 16, top: (obj.top || 0) + 16, name: nextName(obj.cutatooType || "layer") });
        clone.cutatooType = obj.cutatooType;
        fCanvas.add(clone);
        fCanvas.setActiveObject(clone);
      });
    });
  }

  function renameLayer(obj, name) {
    withLayerCommand("Rename layer", () => { obj.name = name; });
  }

  function setVisible(obj, visible) {
    withLayerCommand(visible ? "Show layer" : "Hide layer", () => { obj.visible = visible; });
  }

  function setLocked(obj, locked) {
    withLayerCommand(locked ? "Lock layer" : "Unlock layer", () => {
      obj.locked = locked;
      obj.selectable = !locked;
      obj.evented = !locked;
      obj.lockMovementX = locked; obj.lockMovementY = locked;
      obj.lockScalingX = locked; obj.lockScalingY = locked;
      obj.lockRotation = locked;
    });
  }

  function setOpacity(obj, opacity01) {
    obj.opacity = opacity01; // live preview while dragging — not committed to history yet
    fCanvas.renderAll();
  }

  function snapshot() {
    return fCanvas.toJSON(["name", "locked", "cutatooType"]);
  }

  function commitSnapshot(beforeJSON, label) {
    const after = fCanvas.toJSON(["name", "locked", "cutatooType"]);
    pushCommand({
      label, kind: "layer",
      undo: () => fCanvas.loadFromJSON(beforeJSON, () => { fCanvas.renderAll(); notifyChange(); }),
      redo: () => fCanvas.loadFromJSON(after, () => { fCanvas.renderAll(); notifyChange(); }),
    });
  }

  function setBlendMode(obj, mode) {
    withLayerCommand("Change blend mode", () => { obj.globalCompositeOperation = mode === "source-over" ? undefined : mode; });
  }

  function reorder(obj, direction) {
    withLayerCommand(direction === "up" ? "Bring forward" : "Send backward", () => {
      if (direction === "up") fCanvas.bringForward(obj);
      else fCanvas.sendBackwards(obj);
    });
  }

  function getLayerList() {
    if (!fCanvas) return [];
    return fCanvas.getObjects().slice().reverse().map((obj) => ({
      obj,
      name: obj.name || "Layer",
      type: obj.cutatooType || "shape",
      visible: obj.visible !== false,
      locked: !!obj.locked,
      opacity: obj.opacity == null ? 1 : obj.opacity,
      blendMode: obj.globalCompositeOperation || "source-over",
      selected: fCanvas.getActiveObject() === obj,
    }));
  }

  function selectLayer(obj) {
    fCanvas.setActiveObject(obj);
    fCanvas.renderAll();
    notifyChange();
  }

  function hasLayers() { return fCanvas && fCanvas.getObjects().length > 0; }

  /* ---------------------------------------------------------
     Compositing (for preview / export / thumbnail)
  --------------------------------------------------------- */
  function renderComposite(bgCanvas) {
    const out = document.createElement("canvas");
    out.width = bgCanvas.width; out.height = bgCanvas.height;
    const ctx = out.getContext("2d");
    ctx.drawImage(bgCanvas, 0, 0);
    if (fCanvas) {
      const layerEl = fCanvas.lowerCanvasEl;
      ctx.drawImage(layerEl, 0, 0, out.width, out.height);
    }
    return out;
  }

  /* ---------------------------------------------------------
     Save / load
  --------------------------------------------------------- */
  function toJSON() {
    return fCanvas ? fCanvas.toJSON(["name", "locked", "cutatooType"]) : null;
  }
  function loadJSON(json, cb) {
    if (!fCanvas) return;
    if (!json || !json.objects || json.objects.length === 0) { fCanvas.clear(); if (cb) cb(); return; }
    fCanvas.loadFromJSON(json, () => { fCanvas.renderAll(); if (cb) cb(); });
  }

  return {
    init, resize, getCanvas, onChange,
    pushBgCommand, undo, redo, canUndo, canRedo,
    addObject, removeSelected, duplicateSelected, renameLayer,
    setVisible, setLocked, setOpacity, setBlendMode, reorder,
    getLayerList, selectLayer, hasLayers,
    renderComposite, toJSON, loadJSON,
    BLEND_MODES, withLayerCommand, snapshot, commitSnapshot,
    registerLayerTool, getLayerToolList, getLayerTool,
  };
})();
