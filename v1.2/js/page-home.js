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
    return `<svg width="44" height="44" viewBox="0 0 32 32"><path d="M9 5.5C6 8 4.5 12 5.5 17c1 5.4 4.8 9.5 10.5 9.5S26 22.4 27 17c1-5-.5-9-3.5-11.5C21 3.2 17.8 2 16 2s-4.9 1.2-7 3.5Z" fill="url(#potatoGrad)" opacity="0.55"/></svg>`;
  }

  function refresh() {
    S.$("#homeGreeting").textContent = greeting() + " 👋";
    const projects = S.getState().projects
      .filter((p) => !p.archived)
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
