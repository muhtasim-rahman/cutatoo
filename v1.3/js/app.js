/* ===========================================================
   CUTATOO — app.js (core)
=========================================================== */
window.Cutatoo = (function () {
  "use strict";
  const DB = window.CutatooDB;

  const state = {
    activePage: "home",
    projects: [],   // cached list (metadata + blobs) from IndexedDB
    folders: [],
    pages: {},      // registered page modules {refresh()}
  };

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  function uid() { return DB.uid(); }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function formatRelativeTime(ts) {
    const diff = Date.now() - ts;
    const min = Math.floor(diff / 60000);
    if (min < 1) return "Just now";
    if (min < 60) return min + "m ago";
    const hr = Math.floor(min / 60);
    if (hr < 24) return hr + "h ago";
    const day = Math.floor(hr / 24);
    if (day < 7) return day + "d ago";
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function blobToImage(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { resolve(img); };
      img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type || "image/png", quality));
  }

  /* ---------------------------------------------------------
     Generic sheet / dialog helpers
  --------------------------------------------------------- */
  function openSheet(id) { const el = $(id); if (el) el.hidden = false; }
  function closeSheet(id) { const el = $(id); if (el) el.hidden = true; }

  function wireOverlayDismiss(overlaySelector) {
    const overlay = $(overlaySelector);
    if (!overlay) return;
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.hidden = true; });
  }

  function showConfirm(title, body, okLabel) {
    return new Promise((resolve) => {
      $("#confirmTitle").textContent = title;
      $("#confirmBody").textContent = body;
      $("#confirmOkBtn").textContent = okLabel || "Confirm";
      openSheet("#confirmOverlay");
      const okBtn = $("#confirmOkBtn");
      const cancelBtn = $("#confirmCancelBtn");
      function cleanup(result) {
        closeSheet("#confirmOverlay");
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        resolve(result);
      }
      function onOk() { cleanup(true); }
      function onCancel() { cleanup(false); }
      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
    });
  }

  /* ---------------------------------------------------------
     Project data helpers
  --------------------------------------------------------- */
  async function refreshProjectsCache() {
    state.projects = await DB.getAllProjects();
    state.folders = await DB.getAllFolders();
    return state.projects;
  }

  function newProjectSkeleton(name, w, h) {
    const now = Date.now();
    return {
      id: uid(),
      name: name || "Untitled project",
      createdAt: now,
      updatedAt: now,
      starred: false,
      archived: false,
      folderId: null,
      canvasWidth: w,
      canvasHeight: h,
      originalBlob: null,
      thumbnailDataUrl: null,
      ops: [],
    };
  }

  async function createBlankProject(name, w, h, bgColor) {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bgColor || "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    const blob = await canvasToBlob(canvas, "image/png");
    const project = newProjectSkeleton(name, w, h);
    project.originalBlob = blob;
    project.thumbnailDataUrl = canvas.toDataURL("image/jpeg", window.CutatooSettings ? window.CutatooSettings.thumbnailQualityValue() : 0.7);
    await DB.saveProject(project);
    await refreshProjectsCache();
    return project;
  }

  async function createImportedProject(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const img = new Image();
        img.onload = async () => {
          const thumbCanvas = document.createElement("canvas");
          const maxDim = 320;
          const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
          thumbCanvas.width = img.naturalWidth * scale;
          thumbCanvas.height = img.naturalHeight * scale;
          thumbCanvas.getContext("2d").drawImage(img, 0, 0, thumbCanvas.width, thumbCanvas.height);

          const name = (file.name || "photo").replace(/\.[^.]+$/, "");
          const project = newProjectSkeleton(name, img.naturalWidth, img.naturalHeight);
          project.originalBlob = file;
          project.thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", window.CutatooSettings ? window.CutatooSettings.thumbnailQualityValue() : 0.75);
          await DB.saveProject(project);
          await refreshProjectsCache();
          resolve(project);
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function duplicateProject(id) {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    const copy = Object.assign({}, p, {
      id: uid(),
      name: p.name + " copy",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      starred: false,
    });
    await DB.saveProject(copy);
    await refreshProjectsCache();
    return copy;
  }

  async function toggleStar(id) {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    p.starred = !p.starred;
    p.updatedAt = Date.now();
    await DB.saveProject(p);
    await refreshProjectsCache();
  }

  async function toggleArchive(id) {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    p.archived = !p.archived;
    p.updatedAt = Date.now();
    await DB.saveProject(p);
    await refreshProjectsCache();
  }

  async function renameProject(id, newName) {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    p.name = newName.trim() || p.name;
    p.updatedAt = Date.now();
    await DB.saveProject(p);
    await refreshProjectsCache();
  }

  async function moveToFolder(id, folderId) {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    p.folderId = folderId;
    p.updatedAt = Date.now();
    await DB.saveProject(p);
    await refreshProjectsCache();
  }

  async function removeProject(id) {
    // Soft delete — moves to the 14-day Recycle Bin instead of erasing immediately.
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    p.deletedAt = Date.now();
    await DB.saveProject(p);
    await refreshProjectsCache();
  }

  async function restoreProject(id) {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    delete p.deletedAt;
    p.updatedAt = Date.now();
    await DB.saveProject(p);
    await refreshProjectsCache();
  }

  async function permanentlyDeleteProject(id) {
    await DB.deleteProject(id);
    await refreshProjectsCache();
  }

  const TRASH_RETENTION_MS_DEFAULT = 14 * 24 * 60 * 60 * 1000;

  async function purgeExpiredTrash() {
    const days = window.CutatooSettings ? window.CutatooSettings.get().binRetentionDays : 14;
    const retentionMs = (days || 14) * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const expired = state.projects.filter((p) => p.deletedAt && now - p.deletedAt > retentionMs);
    for (const p of expired) await DB.deleteProject(p.id);
    if (expired.length) await refreshProjectsCache();
  }

  async function createFolder(name) {
    const folder = { id: uid(), name, createdAt: Date.now() };
    await DB.saveFolder(folder);
    await refreshProjectsCache();
    return folder;
  }

  /* ---------------------------------------------------------
     Shared project card renderer (used by Home + Projects)
  --------------------------------------------------------- */
  function starIconSvg() {
    return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6.3 6.9.7-5.2 4.6 1.6 6.8L12 17.6 5.8 20.9l1.6-6.8-5.2-4.6 6.9-.7L12 2.5z"/></svg>`;
  }

  function projectCardHtml(p) {
    const thumb = p.thumbnailDataUrl
      ? `<img src="${p.thumbnailDataUrl}" alt="">`
      : "";
    return `
      <div class="project-card ${selectedIds.has(p.id) ? "selected" : ""}" data-id="${p.id}">
        <div class="project-thumb">
          ${thumb}
          ${p.starred ? `<div class="project-star-badge">${starIconSvg()}</div>` : ""}
          ${selectMode ? `<div class="project-select-badge"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>` : ""}
        </div>
        <div class="project-meta">
          <div>
            <div class="project-name">${escapeHtml(p.name)}</div>
            <div class="project-time">${formatRelativeTime(p.updatedAt)}</div>
          </div>
          <button class="project-dots" data-dots-id="${p.id}" aria-label="More options">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/></svg>
          </button>
        </div>
      </div>
    `;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  /* ---------------------------------------------------------
     Multi-select (long-press) + bulk actions
  --------------------------------------------------------- */
  let selectMode = false;
  const selectedIds = new Set();

  function updateBulkBar() {
    const bar = $("#bulkBar");
    if (!selectMode || selectedIds.size === 0) { bar.hidden = true; return; }
    bar.hidden = false;
    $("#bulkCount").textContent = selectedIds.size + " selected";
  }

  function enterSelectMode(firstId) {
    selectMode = true;
    selectedIds.clear();
    selectedIds.add(firstId);
    refreshCurrentPage();
  }

  function exitSelectMode() {
    selectMode = false;
    selectedIds.clear();
    refreshCurrentPage();
  }

  function toggleSelect(id) {
    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
    if (selectedIds.size === 0) { selectMode = false; }
    refreshCurrentPage();
  }

  function wireProjectGrid(gridEl, onOpen) {
    $all(".project-card", gridEl).forEach((card) => {
      let pressTimer = null;
      let moved = false;
      card.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".project-dots")) return;
        moved = false;
        pressTimer = setTimeout(() => { if (!moved) enterSelectMode(card.dataset.id); }, 480);
      });
      card.addEventListener("pointermove", () => { moved = true; clearTimeout(pressTimer); });
      card.addEventListener("pointerup", () => clearTimeout(pressTimer));
      card.addEventListener("pointercancel", () => clearTimeout(pressTimer));
      card.addEventListener("click", (e) => {
        if (e.target.closest(".project-dots")) return;
        if (selectMode) { toggleSelect(card.dataset.id); return; }
        onOpen(card.dataset.id);
      });
    });
    $all(".project-dots", gridEl).forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openProjectActionsSheet(btn.dataset.dotsId);
      });
    });
    updateBulkBar();
  }

  function initBulkBar() {
    $("#bulkCancelBtn").addEventListener("click", exitSelectMode);
    $("#bulkStarBtn").addEventListener("click", async () => {
      for (const id of selectedIds) await toggleStar(id);
      exitSelectMode();
    });
    $("#bulkArchiveBtn").addEventListener("click", async () => {
      for (const id of selectedIds) await toggleArchive(id);
      exitSelectMode();
    });
    $("#bulkDeleteBtn").addEventListener("click", async () => {
      const ok = await showConfirm("Move to Bin?", `${selectedIds.size} project(s) will be moved to the Recycle Bin.`, "Move to Bin");
      if (ok) { for (const id of selectedIds) await removeProject(id); exitSelectMode(); }
    });
    $("#bulkFolderBtn").addEventListener("click", () => {
      const ids = [...selectedIds];
      openFolderSheet(null, async (folderId) => {
        for (const id of ids) await moveToFolder(id, folderId);
        exitSelectMode();
      });
    });
  }

  /* ---------------------------------------------------------
     Project ⋯ actions sheet
  --------------------------------------------------------- */
  function openProjectActionsSheet(projectId) {
    const p = state.projects.find((x) => x.id === projectId);
    if (!p) return;
    $("#projActionsTitle").textContent = p.name;
    const list = $("#projActionsList");

    const rows = [
      { icon: iconStar(), label: p.starred ? "Unstar" : "Star", action: "star" },
      { icon: iconPencil(), label: "Rename", action: "rename" },
      { icon: iconCopy(), label: "Duplicate", action: "duplicate" },
      { icon: iconFolder(), label: "Move to folder", action: "folder" },
      { icon: iconArchive(), label: p.archived ? "Unarchive" : "Archive", action: "archive" },
      { icon: iconShare(), label: "Share", action: "share" },
      { icon: iconExport(), label: "Export as .cutatoo", action: "export" },
      { icon: iconTrash(), label: "Move to Bin", action: "delete", danger: true },
    ];

    list.innerHTML = rows.map((r) => `
      <button class="action-row ${r.danger ? "danger" : ""}" data-action="${r.action}">
        <span class="ar-icon">${r.icon}</span>${r.label}
      </button>
    `).join("");

    $all(".action-row", list).forEach((btn) => {
      btn.addEventListener("click", async () => {
        closeSheet("#projActionsOverlay");
        await handleProjectAction(p.id, btn.dataset.action);
      });
    });

    openSheet("#projActionsOverlay");
  }

  async function handleProjectAction(id, action) {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    if (action === "star") { await toggleStar(id); refreshCurrentPage(); }
    else if (action === "rename") { openRenameSheet(id); }
    else if (action === "duplicate") { await duplicateProject(id); refreshCurrentPage(); }
    else if (action === "folder") { openFolderSheet(id); }
    else if (action === "archive") { await toggleArchive(id); refreshCurrentPage(); }
    else if (action === "share") { await shareProjectImage(p); }
    else if (action === "export") {
      try { await window.CutatooFileFormat.exportCutatoo(p); }
      catch (e) { await showConfirm("Export failed", "Something went wrong while creating the project file. Please try again.", "OK"); }
    }
    else if (action === "delete") {
      const requireConfirm = window.CutatooSettings ? window.CutatooSettings.get().confirmDelete : true;
      const ok = requireConfirm
        ? await showConfirm("Move to Bin?", `"${p.name}" will be moved to the Recycle Bin and kept for 14 days before it's permanently deleted.`, "Move to Bin")
        : true;
      if (ok) { await removeProject(id); refreshCurrentPage(); }
    }
  }

  function openRenameSheet(id) {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    const input = $("#renameInput");
    input.value = p.name;
    openSheet("#renameOverlay");
    const btn = $("#renameConfirmBtn");
    function onConfirm() {
      renameProject(id, input.value).then(() => {
        closeSheet("#renameOverlay");
        refreshCurrentPage();
        btn.removeEventListener("click", onConfirm);
      });
    }
    btn.addEventListener("click", onConfirm);
  }

  function openFolderSheet(projectId, onSelect) {
    const list = $("#folderList");
    function render() {
      const options = [{ id: null, name: "No folder" }].concat(state.folders);
      list.innerHTML = options.map((f) => `<button class="action-row" data-folder="${f.id === null ? "" : f.id}">${iconFolder()}${escapeHtml(f.name)}</button>`).join("");
      $all(".action-row", list).forEach((btn) => {
        btn.addEventListener("click", async () => {
          const folderId = btn.dataset.folder || null;
          if (projectId) { await moveToFolder(projectId, folderId); refreshCurrentPage(); }
          else if (onSelect) { onSelect(folderId); }
          closeSheet("#folderOverlay");
        });
      });
    }
    render();
    openSheet("#folderOverlay");
    const createBtn = $("#newFolderCreateBtn");
    const nameInput = $("#newFolderNameInput");
    function onCreate() {
      const name = nameInput.value.trim();
      if (!name) return;
      createFolder(name).then(() => { nameInput.value = ""; render(); });
    }
    createBtn.onclick = onCreate;
  }

  async function renderProjectFinalCanvas(p) {
    const img = await blobToImage(p.originalBlob);
    const baseCanvas = document.createElement("canvas");
    baseCanvas.width = img.naturalWidth; baseCanvas.height = img.naturalHeight;
    baseCanvas.getContext("2d").drawImage(img, 0, 0);

    const pipeline = window.CutatooPipeline.createInstance(baseCanvas);
    if (p.ops && p.ops.length) { try { pipeline.loadOps(p.ops); } catch (e) { /* fall back to unedited */ } }
    const preview = pipeline.getPreview();

    const out = document.createElement("canvas");
    out.width = preview.width; out.height = preview.height;
    const ctx = out.getContext("2d");
    ctx.drawImage(preview, 0, 0);

    if (p.layersJSON && p.layersJSON.objects && p.layersJSON.objects.length) {
      const tempEl = document.createElement("canvas");
      const tempFabric = new fabric.Canvas(tempEl, { width: preview.width, height: preview.height });
      await new Promise((resolve) => tempFabric.loadFromJSON(p.layersJSON, resolve));
      tempFabric.renderAll();
      ctx.drawImage(tempFabric.lowerCanvasEl, 0, 0, out.width, out.height);
      tempFabric.dispose();
    }
    return out;
  }

  async function shareProjectImage(p) {
    try {
      const canvas = await renderProjectFinalCanvas(p);
      const blob = await canvasToBlob(canvas, "image/png");
      const file = new File([blob], p.name + ".png", { type: "image/png" });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: p.name });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = p.name + ".png"; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } catch (e) { /* share cancelled or unsupported — silently ignore */ }
  }

  /* Small inline icon set reused in action sheets */
  function iconStar() { return `<svg viewBox="0 0 24 24" fill="none"><path d="M12 2.5l2.9 6.3 6.9.7-5.2 4.6 1.6 6.8L12 17.6 5.8 20.9l1.6-6.8-5.2-4.6 6.9-.7L12 2.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`; }
  function iconPencil() { return `<svg viewBox="0 0 24 24" fill="none"><path d="M4 20h4L18.5 9.5a2 2 0 0 0 0-2.8L17.3 5.5a2 2 0 0 0-2.8 0L4 16v4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`; }
  function iconCopy() { return `<svg viewBox="0 0 24 24" fill="none"><rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" stroke-width="1.6"/></svg>`; }
  function iconFolder() { return `<svg viewBox="0 0 24 24" fill="none"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" stroke="currentColor" stroke-width="1.6"/></svg>`; }
  function iconArchive() { return `<svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="4.5" width="17" height="4.5" rx="1" stroke="currentColor" stroke-width="1.6"/><path d="M5 9v9a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18V9M10 13h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`; }
  function iconShare() { return `<svg viewBox="0 0 24 24" fill="none"><circle cx="18" cy="5" r="2.2" stroke="currentColor" stroke-width="1.6"/><circle cx="6" cy="12" r="2.2" stroke="currentColor" stroke-width="1.6"/><circle cx="18" cy="19" r="2.2" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.8l7.8-4.6M8 13.2l7.8 4.6" stroke="currentColor" stroke-width="1.6"/></svg>`; }
  function iconExport() { return `<svg viewBox="0 0 24 24" fill="none"><path d="M12 3v11.5M7.5 10l4.5 4.5 4.5-4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 17v2.5A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5V17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`; }
  function iconTrash() { return `<svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`; }

  /* ---------------------------------------------------------
     Navigation
  --------------------------------------------------------- */
  function refreshCurrentPage() {
    refreshProjectsCache().then(() => {
      Object.keys(state.pages).forEach((k) => {
        if (!state.pages[k] || !state.pages[k].refresh) return;
        try { state.pages[k].refresh(); }
        catch (e) { renderPageError(k, e); }
      });
    });
  }

  function registerPage(id, api) { state.pages[id] = api; }

  const PAGE_META = {
    home: { title: "Cutatoo — Free Online Photo Editor", desc: "Cutatoo is a free, all-in-one photo editor that runs entirely in your browser." },
    projects: { title: "Your Projects — Cutatoo", desc: "Browse, search, and organize all your Cutatoo photo projects." },
    create: { title: "New Project — Cutatoo", desc: "Start a new photo project — import a photo or pick a blank canvas size." },
    bin: { title: "Recycle Bin — Cutatoo", desc: "Restore or permanently delete recently removed Cutatoo projects." },
    menu: { title: "Menu — Cutatoo", desc: "Account, preferences, and settings for Cutatoo." },
  };

  function updatePageMeta(id) {
    const meta = PAGE_META[id];
    if (!meta) return;
    document.title = meta.title;
    const descTag = document.querySelector('meta[name="description"]');
    if (descTag) descTag.setAttribute("content", meta.desc);
  }

  function renderPageError(id, err) {
    console.error("Cutatoo: page failed to render:", id, err);
    const container = $("#page-" + id + " .page-content") || $("#page-" + id);
    if (!container) return;
    container.innerHTML = `
      <div class="empty-state">
        <div class="es-title">Something went wrong here</div>
        <div class="es-sub">This section hit an error. The rest of the app is unaffected.</div>
        <button class="btn btn-ghost" id="pageErrRetryBtn" style="margin-top:14px;">Try again</button>
      </div>`;
    const retry = $("#pageErrRetryBtn");
    if (retry) retry.addEventListener("click", () => goToPage(id));
  }

  function goToPage(id) {
    state.activePage = id;
    $all(".app-page").forEach((p) => p.classList.toggle("active", p.id === "page-" + id));
    $all(".tab-item").forEach((t) => t.classList.toggle("active", t.dataset.page === id));
    updatePageMeta(id);
    try { history.replaceState(null, "", id === "home" ? location.pathname + location.search : "#" + id); } catch (e) { /* ignore */ }
    if (state.pages[id] && state.pages[id].refresh) {
      try { state.pages[id].refresh(); }
      catch (e) { renderPageError(id, e); }
    }
  }

  function initNav() {
    $all(".tab-item").forEach((btn) => btn.addEventListener("click", () => goToPage(btn.dataset.page)));
  }

  function initGenericSheetDismiss() {
    ["#projActionsOverlay", "#renameOverlay", "#folderOverlay", "#shareOverlay", "#devOverlay", "#confirmOverlay"].forEach(wireOverlayDismiss);
  }

  function initDevProfile() {
    $("#menuAboutDevBtn").addEventListener("click", () => openSheet("#devOverlay"));
    ["#devAvatarImg2", "#menuAvatarImg"].forEach((sel) => {
      const img = $(sel);
      const fallback = $(sel.replace("Img", "Fallback"));
      img.addEventListener("error", () => { img.style.display = "none"; });
      img.addEventListener("load", () => { if (fallback) fallback.style.display = "none"; });
    });
  }

  function initSheetSwipeGestures() {
    $all(".sheet-overlay .sheet").forEach((sheet) => {
      const handle = sheet.querySelector(".sheet-handle");
      const overlay = sheet.closest(".sheet-overlay");
      if (!handle || !overlay) return;
      let startY = 0, dragY = 0, dragging = false;
      handle.style.cursor = "grab";
      handle.addEventListener("pointerdown", (e) => {
        dragging = true; startY = e.clientY; dragY = 0;
        sheet.style.animation = "none";
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        dragY = Math.max(0, e.clientY - startY);
        sheet.style.transform = `translateY(${dragY}px)`;
      });
      function endDrag() {
        if (!dragging) return;
        dragging = false;
        if (dragY > 110) { overlay.hidden = true; }
        sheet.style.transform = "";
      }
      handle.addEventListener("pointerup", endDrag);
      handle.addEventListener("pointercancel", endDrag);
    });
  }

  async function init() {
    initNav();
    initGenericSheetDismiss();
    initDevProfile();
    initSheetSwipeGestures();
    initBulkBar();
    await refreshProjectsCache();
    const validPages = ["home", "projects", "create", "bin", "menu"];
    const initialHash = location.hash.replace("#", "");
    goToPage(validPages.includes(initialHash) ? initialHash : "home");
  }

  document.addEventListener("DOMContentLoaded", init);

  return {
    $, $all, uid, formatBytes, formatRelativeTime,
    blobToImage, canvasToBlob,
    openSheet, closeSheet, showConfirm,
    getState: () => state,
    refreshProjectsCache, refreshCurrentPage,
    createBlankProject, createImportedProject, duplicateProject,
    toggleStar, toggleArchive, renameProject, moveToFolder, removeProject, createFolder,
    restoreProject, permanentlyDeleteProject, purgeExpiredTrash,
    projectCardHtml, wireProjectGrid, openProjectActionsSheet, openFolderSheet,
    registerPage, goToPage,
    escapeHtml,
  };
})();
