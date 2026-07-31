/* ===========================================================
   CUTATOO — db.js
   Minimal promise-based IndexedDB wrapper for local project storage.
=========================================================== */
window.CutatooDB = (function () {
  "use strict";

  const DB_NAME = "cutatoo-db";
  const DB_VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("projects")) {
          const store = db.createObjectStore("projects", { keyPath: "id" });
          store.createIndex("updatedAt", "updatedAt");
        }
        if (!db.objectStoreNames.contains("folders")) {
          db.createObjectStore("folders", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error);
    });
    return dbPromise;
  }

  function tx(storeName, mode) {
    return open().then((db) => db.transaction(storeName, mode).objectStore(storeName));
  }

  function uid() {
    return "id_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  /* ---------------- Projects ---------------- */
  function saveProject(project) {
    return tx("projects", "readwrite").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.put(project);
          req.onsuccess = () => resolve(project);
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  function getProject(id) {
    return tx("projects", "readonly").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  function getAllProjects() {
    return tx("projects", "readonly").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  function deleteProject(id) {
    return tx("projects", "readwrite").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.delete(id);
          req.onsuccess = () => resolve();
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  /* ---------------- Folders ---------------- */
  function saveFolder(folder) {
    return tx("folders", "readwrite").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.put(folder);
          req.onsuccess = () => resolve(folder);
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  function getAllFolders() {
    return tx("folders", "readonly").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  function deleteFolder(id) {
    return tx("folders", "readwrite").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.delete(id);
          req.onsuccess = () => resolve();
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  /* ---------------- Meta (profile, settings) ---------------- */
  function setMeta(key, value) {
    return tx("meta", "readwrite").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.put({ key, value });
          req.onsuccess = () => resolve(value);
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  function getMeta(key) {
    return tx("meta", "readonly").then(
      (store) =>
        new Promise((resolve, reject) => {
          const req = store.get(key);
          req.onsuccess = () => resolve(req.result ? req.result.value : null);
          req.onerror = (e) => reject(e.target.error);
        })
    );
  }

  return {
    uid,
    saveProject, getProject, getAllProjects, deleteProject,
    saveFolder, getAllFolders, deleteFolder,
    setMeta, getMeta,
  };
})();
