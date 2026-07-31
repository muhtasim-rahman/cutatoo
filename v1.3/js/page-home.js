/* ===========================================================
   CUTATOO — page-home.js
=========================================================== */
(function () {
  "use strict";
  const S = window.Cutatoo;

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  }

  function emptyStateSvg() {
    return `<img src="assets/logo.jpg" alt="" width="44" height="44" style="border-radius:12px;opacity:0.7;">`;
  }

  function refresh() {
    S.$("#homeGreeting").textContent = greeting() + " 👋";
    const projects = S.getState().projects
      .filter((p) => !p.archived && !p.deletedAt)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 8);
    const grid = S.$("#homeRecentGrid");
    if (projects.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          ${emptyStateSvg()}
          <div class="es-title">No projects yet</div>
          <div class="es-sub">Tap "New canvas" or "Import photo" above to get started</div>
        </div>`;
      return;
    }
    grid.innerHTML = `<div class="project-grid">${projects.map((p) => S.projectCardHtml(p)).join("")}</div>`;
    S.wireProjectGrid(grid, (id) => window.CutatooEditor.open(id));
  }

  function wireQuickCards() {
    S.$("#homeNewBlankBtn").addEventListener("click", () => S.goToPage("create"));
    S.$("#homeImportBtn").addEventListener("click", () => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const project = await S.createImportedProject(file);
        window.CutatooEditor.open(project.id);
      });
      input.click();
    });
  }

  S.registerPage("home", { refresh });
  document.addEventListener("DOMContentLoaded", wireQuickCards);
})();
