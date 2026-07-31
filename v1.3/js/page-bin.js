/* ===========================================================
   CUTATOO — page-bin.js
=========================================================== */
(function () {
  "use strict";
  const S = window.Cutatoo;
  const DAY_MS = 24 * 60 * 60 * 1000;

  function daysLeft(p) {
    const days = window.CutatooSettings ? window.CutatooSettings.get().binRetentionDays : 14;
    const elapsed = Date.now() - p.deletedAt;
    return Math.max(0, Math.ceil((days * DAY_MS - elapsed) / DAY_MS));
  }

  function cardHtml(p) {
    const thumb = p.thumbnailDataUrl ? `<img src="${p.thumbnailDataUrl}" alt="">` : "";
    return `
      <div class="project-card" data-id="${p.id}" style="cursor:default;">
        <div class="project-thumb">${thumb}</div>
        <div class="project-meta">
          <div>
            <div class="project-name">${S.escapeHtml(p.name)}</div>
            <div class="project-time">${daysLeft(p)}d left</div>
          </div>
        </div>
        <div class="btn-row" style="padding:0 10px 10px;">
          <button class="btn btn-ghost" data-restore="${p.id}" style="padding:8px;font-size:0.76rem;">Restore</button>
          <button class="btn btn-danger" data-purge="${p.id}" style="padding:8px;font-size:0.76rem;">Delete forever</button>
        </div>
      </div>
    `;
  }

  function refresh() {
    const days = window.CutatooSettings ? window.CutatooSettings.get().binRetentionDays : 14;
    const hint = S.$("#binHint");
    if (hint) hint.textContent = `Items here are kept for ${days} days, then permanently deleted.`;
    S.purgeExpiredTrash().then(() => {
      const trashed = S.getState().projects.filter((p) => p.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt);
      const grid = S.$("#binGrid");
      if (trashed.length === 0) {
        grid.innerHTML = `<div class="empty-state"><div class="es-title">Bin is empty</div><div class="es-sub">Deleted projects show up here for 14 days</div></div>`;
        return;
      }
      grid.innerHTML = `<div class="project-grid">${trashed.map(cardHtml).join("")}</div>`;
      S.$all("[data-restore]", grid).forEach((btn) => {
        btn.addEventListener("click", async () => {
          await S.restoreProject(btn.dataset.restore);
          refresh();
        });
      });
      S.$all("[data-purge]", grid).forEach((btn) => {
        btn.addEventListener("click", async () => {
          const ok = await S.showConfirm("Delete forever?", "This can't be undone — the project and its image will be permanently removed.", "Delete forever");
          if (ok) { await S.permanentlyDeleteProject(btn.dataset.purge); refresh(); }
        });
      });
    });
  }

  S.registerPage("bin", { refresh });
})();
