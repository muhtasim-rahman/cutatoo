/* ===========================================================
   CUTATOO — fileformat.js
   Custom .cutatoo project file: a zip containing manifest.json
   (name, canvas size, full ops history) + original image +
   thumbnail. This is what makes a project fully portable/reopenable.
=========================================================== */
window.CutatooFileFormat = (function () {
  "use strict";
  const S = window.Cutatoo;

  const FORMAT_TAG = "cutatoo-project";
  const FORMAT_VERSION = 1;

  function extFromBlobType(type) {
    if (type === "image/jpeg") return "jpg";
    if (type === "image/webp") return "webp";
    return "png";
  }

  async function buildCutatooBlob(project) {
    const zip = new JSZip();
    const manifest = {
      format: FORMAT_TAG,
      formatVersion: FORMAT_VERSION,
      appVersion: "1.3",
      id: project.id,
      name: project.name,
      canvasWidth: project.canvasWidth,
      canvasHeight: project.canvasHeight,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      starred: project.starred,
      ops: project.ops || [],
      layersJSON: project.layersJSON || null,
      originalExt: extFromBlobType(project.originalBlob.type),
    };
    zip.file("manifest.json", JSON.stringify(manifest, null, 2));
    zip.file("original." + manifest.originalExt, project.originalBlob);
    if (project.thumbnailDataUrl) {
      const b64 = project.thumbnailDataUrl.split(",")[1];
      zip.file("thumbnail.jpg", b64, { base64: true });
    }
    return zip.generateAsync({ type: "blob" });
  }

  async function exportCutatoo(project) {
    const blob = await buildCutatooBlob(project);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = (project.name || "project").replace(/[^\w\- ]/g, "") + ".cutatoo";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function importCutatoo(file) {
    const zip = await JSZip.loadAsync(file);
    const manifestFile = zip.file("manifest.json");
    if (!manifestFile) throw new Error("Not a valid .cutatoo file");
    const manifestText = await manifestFile.async("string");
    const manifest = JSON.parse(manifestText);
    if (manifest.format !== FORMAT_TAG) throw new Error("Not a valid .cutatoo file");

    const originalEntry = zip.file("original." + manifest.originalExt);
    if (!originalEntry) throw new Error("Project file is missing its image");
    const originalBlob = await originalEntry.async("blob");

    let thumbnailDataUrl = null;
    const thumbEntry = zip.file("thumbnail.jpg");
    if (thumbEntry) {
      const thumbBlob = await thumbEntry.async("blob");
      thumbnailDataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(thumbBlob);
      });
    }

    const project = {
      id: S.uid(), // always import as a new project to avoid clobbering
      name: (manifest.name || "Imported project") + " (imported)",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      starred: false,
      archived: false,
      folderId: null,
      canvasWidth: manifest.canvasWidth,
      canvasHeight: manifest.canvasHeight,
      originalBlob,
      thumbnailDataUrl,
      ops: manifest.ops || [],
      layersJSON: manifest.layersJSON || null,
    };

    await window.CutatooDB.saveProject(project);
    await S.refreshProjectsCache();
    return project;
  }

  return { exportCutatoo, importCutatoo, buildCutatooBlob };
})();
