/* ===========================================================
   CUTATOO — page-projects.js
   Recent row, folders-first grid, sort/filter, live search.
=========================================================== */
(function () {
  "use strict";
  const S = window.Cutatoo;

  let activeFilter = "all";
  let searchTerm = "";
  let sortMode = "time"; // time | az | za | size

  function computeChips() {
    const folders = S.getState().folders;
    const base = [{ id: "all", label: "All" }, { id: "starred", label: "Starred" }, { id: "archived", label: "Archived" }];
    return base.concat(folders.map((f) => ({ id: "folder:" + f.id, label: f.name })));
  }

  function renderChips() {
    const row = S.$("#projFilterChips");
    const chips = computeChips();
    row.innerHTML = chips.map((c) => `<button class="filter-chip ${activeFilter === c.id ? "active" : ""}" data-id="${c.id}">${c.label}</button>`).join("");
    S.$all(".filter-chip", row).forEach((btn) => btn.addEventListener("click", () => { activeFilter = btn.dataset.id; renderAll(); }));
  }

  function renderSortSeg() {
    S.$all("#projSortSeg button").forEach((b) => {
      b.classList.toggle("active", b.dataset.v === sortMode);
      b.onclick = () => { sortMode = b.dataset.v; renderAll(); };
    });
  }

  function matches(p) {
    if (p.deletedAt) return false;
    if (searchTerm && !p.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    if (activeFilter === "all") return !p.archived;
    if (activeFilter === "starred") return p.starred && !p.archived;
    if (activeFilter === "archived") return p.archived;
    if (activeFilter.startsWith("folder:")) return p.folderId === activeFilter.slice(7);
    return true;
  }

  function sortProjects(list) {
    const arr = list.slice();
    if (sortMode === "az") arr.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortMode === "za") arr.sort((a, b) => b.name.localeCompare(a.name));
    else if (sortMode === "size") arr.sort((a, b) => (b.originalBlob ? b.originalBlob.size : 0) - (a.originalBlob ? a.originalBlob.size : 0));
    else arr.sort((a, b) => b.updatedAt - a.updatedAt); // time (default)
    return arr;
  }

  const TITLES = { all: "All projects", starred: "Starred", archived: "Archived" };

  function renderRecent() {
    const section = S.$("#projRecentSection");
    if (activeFilter !== "all" || searchTerm) { section.hidden = true; return; }
    const recent = S.getState().projects.filter((p) => !p.archived && !p.deletedAt).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 7);
    if (recent.length === 0) { section.hidden = true; return; }
    section.hidden = false;
    const row = S.$("#projRecentRow");
    row.innerHTML = recent.map((p) => S.projectCardHtml(p)).join("");
    S.wireProjectGrid(row, (id) => window.CutatooEditor.open(id));
  }

  function renderFolders() {
    const section = S.$("#projFoldersSection");
    const folders = S.getState().folders;
    if (activeFilter !== "all" || searchTerm || folders.length === 0) { section.hidden = true; return; }
    section.hidden = false;
    const grid = S.$("#projFoldersGrid");
    const counts = folders.map((f) => ({
      f,
      count: S.getState().projects.filter((p) => p.folderId === f.id && !p.deletedAt).length,
    }));
    grid.innerHTML = `<div class="project-grid">${counts.map(({ f, count }) => `
      <button class="folder-card" data-folder="${f.id}">
        <div class="fc-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" stroke="currentColor" stroke-width="1.6"/></svg></div>
        <div>
          <div class="fc-name">${S.escapeHtml(f.name)}</div>
          <div class="fc-count">${count} item${count === 1 ? "" : "s"}</div>
        </div>
      </button>
    `).join("")}</div>`;
    S.$all(".folder-card", grid).forEach((btn) => {
      btn.addEventListener("click", () => { activeFilter = "folder:" + btn.dataset.folder; renderAll(); });
    });
  }

  function renderGrid() {
    const list = sortProjects(S.getState().projects.filter(matches));
    const grid = S.$("#projAllGrid");
    S.$("#projGridTitle").textContent = TITLES[activeFilter] || "Folder";
    if (list.length === 0) {
      grid.innerHTML = `<div class="empty-state"><div class="es-title">Nothing here</div><div class="es-sub">Try a different filter, or start a new project</div></div>`;
      return;
    }
    grid.innerHTML = `<div class="project-grid">${list.map((p) => S.projectCardHtml(p)).join("")}</div>`;
    S.wireProjectGrid(grid, (id) => window.CutatooEditor.open(id));
  }

  function renderAll() {
    renderChips();
    renderSortSeg();
    renderRecent();
    renderFolders();
    renderGrid();
  }

  S.registerPage("projects", { refresh: renderAll });

  document.addEventListener("DOMContentLoaded", () => {
    const input = S.$("#projSearchInput");
    const clearBtn = S.$("#projSearchClear");
    input.addEventListener("input", (e) => {
      searchTerm = e.target.value;
      clearBtn.hidden = !searchTerm;
      renderAll();
    });
    clearBtn.addEventListener("click", () => {
      searchTerm = ""; input.value = ""; clearBtn.hidden = true; renderAll();
    });
    S.$("#projNewFolderBtn").addEventListener("click", () => {
      S.openFolderSheet(null, (folderId) => {
        activeFilter = folderId ? "folder:" + folderId : "all";
        renderAll();
      });
    });
  });
})();
