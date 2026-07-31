/* ===========================================================
   CUTATOO — pipeline.js
   Tool registry + non-destructive ops chain (the core fix:
   lets multiple tools apply to the same image in one session).
=========================================================== */
window.CutatooPipeline = (function () {
  "use strict";

  const tools = {};      // id -> tool api
  const toolOrder = [];  // display order

  function registerTool(id, api) {
    tools[id] = api;
    toolOrder.push(id);
  }
  function getTool(id) { return tools[id]; }
  function getToolList() { return toolOrder.map((id) => tools[id]); }

  function cloneCanvas(src) {
    const c = document.createElement("canvas");
    c.width = src.width; c.height = src.height;
    c.getContext("2d").drawImage(src, 0, 0);
    return c;
  }

  function applyOp(sourceCanvas, op) {
    const tool = tools[op.type];
    if (!tool || !tool.apply) return cloneCanvas(sourceCanvas);
    try {
      return tool.apply(sourceCanvas, op.params) || cloneCanvas(sourceCanvas);
    } catch (e) {
      console.error("Cutatoo: op failed", op.type, e);
      return cloneCanvas(sourceCanvas);
    }
  }

  /* ---------------------------------------------------------
     Pipeline instance — wraps an original image + ops chain
  --------------------------------------------------------- */
  function createInstance(originalCanvas) {
    let base = originalCanvas;
    let ops = [];
    let redoStack = [];
    let cache = []; // cache[i] = canvas after ops[0..i] applied to base

    function rebuildFrom(index) {
      // index = first ops index that needs recompute (inclusive)
      let prev = index === 0 ? base : cache[index - 1];
      for (let i = index; i < ops.length; i++) {
        cache[i] = applyOp(prev, ops[i]);
        prev = cache[i];
      }
      cache.length = ops.length;
    }

    function getPreview() {
      if (ops.length === 0) return base;
      return cache[cache.length - 1];
    }

    function getPreCanvasForNewOp() {
      // the canvas a *new* tool session should start from (current full preview)
      return getPreview();
    }

    function addOp(op) {
      ops.push(op);
      redoStack = [];
      rebuildFrom(ops.length - 1);
      return getPreview();
    }

    function replaceLastOp(op) {
      if (ops.length === 0) return addOp(op);
      ops[ops.length - 1] = op;
      rebuildFrom(ops.length - 1);
      return getPreview();
    }

    function canUndo() { return ops.length > 0; }
    function canRedo() { return redoStack.length > 0; }

    function undo() {
      if (!canUndo()) return getPreview();
      const popped = ops.pop();
      cache.pop();
      redoStack.push(popped);
      return getPreview();
    }

    function redo() {
      if (!canRedo()) return getPreview();
      const op = redoStack.pop();
      ops.push(op);
      rebuildFrom(ops.length - 1);
      return getPreview();
    }

    function loadOps(savedOps) {
      ops = savedOps.slice();
      redoStack = [];
      cache = [];
      if (ops.length) rebuildFrom(0);
      return getPreview();
    }

    function getOps() { return ops.slice(); }
    function getOriginal() { return base; }

    return {
      getPreview, getPreCanvasForNewOp,
      addOp, replaceLastOp,
      undo, redo, canUndo, canRedo,
      loadOps, getOps, getOriginal,
    };
  }

  return { registerTool, getTool, getToolList, createInstance, cloneCanvas };
})();
