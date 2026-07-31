/* ===========================================================
   CUTATOO — Image layer tool
   Adds another image on top of the current photo as a movable,
   resizable layer — this is the "same photo, multiple images"
   use case (stickers, overlays, second photo, etc).
=========================================================== */
(function () {
  "use strict";
  const L = window.CutatooLayers;
  const S = window.Cutatoo;

  L.registerLayerTool("image", {
    id: "image",
    label: "Image",
    icon: `<svg viewBox="0 0 24 24" fill="none"><rect x="3" y="4.5" width="18" height="15" rx="2.4" stroke="currentColor" stroke-width="1.6"/><circle cx="8.3" cy="9.3" r="1.5" stroke="currentColor" stroke-width="1.6"/><path d="M4 16.5l4.8-4.8a1.8 1.8 0 0 1 2.5 0l6.7 6.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    onOpen(host, api) {
      host.innerHTML = `
        <button class="btn btn-primary" id="imgAddBtn">+ Add image to canvas</button>
        <p class="hint" style="margin-top:10px;">Drag, resize, or rotate it once placed — it becomes its own layer, separate from your main photo.</p>
      `;
      const btn = S.$("#imgAddBtn", host);
      const input = document.createElement("input");
      input.type = "file"; input.accept = "image/*"; input.hidden = true;
      document.body.appendChild(input);
      btn.addEventListener("click", () => input.click());
      input.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          fabric.Image.fromURL(ev.target.result, (img) => {
            const canvas = L.getCanvas();
            const maxDim = canvas.width * 0.5;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            img.set({ left: canvas.width * 0.25, top: canvas.height * 0.25, scaleX: scale, scaleY: scale });
            L.addObject(img, "image", "Add image layer");
          });
        };
        reader.readAsDataURL(file);
        input.value = "";
      });
      api._imgCleanup = () => { input.remove(); };
    },
    onClose(api) { if (api._imgCleanup) api._imgCleanup(); },
  });
})();
