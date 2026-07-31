/* ===========================================================
   CUTATOO — page-projects.js
=========================================================== */
(function () {
  "use strict";
  const S = window.Cutatoo;

  let activeFilter = "all";
  let searchTerm = "";

  function computeChips() {
    const folders = S.getState().folders;
    const base = [{ id: "all", label: "All" }, { id: "starred", label: "Starred" }, { id: "archived", label: "Archived" }];
    return base.concat(folders.map((f) => ({ id: "folder:" + f.id, label: f.name })));
  }

  function renderChips() {
    const row = S.$("#projFilterChips");
    const chips = computeChips();
    row.innerHTML = chips.map((c) => `<button class="filter-chip ${activeFilter === c.id ? "active" : ""}" data-id="${c.id}">${c.label}</button>`).join("");
    S.$all(".filter-chip", row).forEach((btn) => btn.addEventListener("click", () => { activeFilter = btn.dataset.id; renderChips(); renderGrid(); }));
  }

  function matches(p) {
    if (searchTerm && !p.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    if (activeFilter === "all") return !p.archived;
    if (activeFilter === "starred") return p.starred && !p.archived;
    if (activeFilter === "archived") return p.archived;
    if (activeFilter.startsWith("folder:")) return p.folderId === activeFilter.slice(7);
    return true;
  }

  const TITLES = { all: "All projects", starred: "Starred", archived: "Archived" };

  function renderGrid() {
    const list = S.getState().projects.filter(matches).sort((a, b) => b.updatedAt - a.updatedAt);
    const grid = S.$("#projAllGrid");
    S.$("#projGridTitle").textContent = TITLES[activeFilter] || "Folder";
    if (list.length === 0) {
      grid.innerHTML = `<div class="empty-state"><div class="es-title">Nothing here</div><div class="es-sub">Try a different filter, or start a new project</div></div>`;
      return;
    }
    grid.innerHTML = `<div class="project-grid">${list.map((p) => S.projectCardHtml(p)).join("")}</div>`;
    S.wireProjectGrid(grid, (id) => window.CutatooEditor.open(id));
  }

  function refresh() { renderChips(); renderGrid(); }

  S.registerPage("projects", { refresh });

  document.addEventListener("DOMContentLoaded", () => {
    S.$("#projSearchInput").addEventListener("input", (e) => { searchTerm = e.target.value; renderGrid(); });
    S.$("#projNewFolderBtn").addEventListener("click", () => {
      S.openFolderSheet(null, (folderId) => {
        activeFilter = folderId ? "folder:" + folderId : "all";
        renderChips(); renderGrid();
      });
    });
  });
})();
