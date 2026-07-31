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
    project.thumbnailDataUrl = canvas.toDataURL("image/jpeg", 0.7);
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
          project.thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", 0.75);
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
    await DB.deleteProject(id);
    await refreshProjectsCache();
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
      <div class="project-card" data-id="${p.id}">
        <div class="project-thumb">
          ${thumb}
          ${p.starred ? `<div class="project-star-badge">${starIconSvg()}</div>` : ""}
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

  function wireProjectGrid(gridEl, onOpen) {
    $all(".project-card", gridEl).forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest(".project-dots")) return;
        onOpen(card.dataset.id);
      });
    });
    $all(".project-dots", gridEl).forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openProjectActionsSheet(btn.dataset.dotsId);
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
      { icon: iconTrash(), label: "Delete", action: "delete", danger: true },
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
      const ok = await showConfirm("Delete this project?", `"${p.name}" will be permanently removed. This can't be undone.`, "Delete");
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

  async function shareProjectImage(p) {
    try {
      const img = await blobToImage(p.originalBlob);
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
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
        if (state.pages[k] && state.pages[k].refresh) state.pages[k].refresh();
      });
    });
  }

  function registerPage(id, api) { state.pages[id] = api; }

  function goToPage(id) {
    state.activePage = id;
    $all(".app-page").forEach((p) => p.classList.toggle("active", p.id === "page-" + id));
    $all(".tab-item").forEach((t) => t.classList.toggle("active", t.dataset.page === id));
    if (state.pages[id] && state.pages[id].refresh) state.pages[id].refresh();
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

  async function init() {
    initNav();
    initGenericSheetDismiss();
    initDevProfile();
    await refreshProjectsCache();
    goToPage("home");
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
    projectCardHtml, wireProjectGrid, openProjectActionsSheet, openFolderSheet,
    registerPage, goToPage,
    escapeHtml,
  };
})();
