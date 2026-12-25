(() => {
  "use strict";

  // IndexedDB storage for pictures (too big for localStorage).
  // items/results: OCR Test page. captures: the exact picture behind each history entry.
  const STORES = { items: "id", results: "key", captures: "id" };
  let connection = null;

  function open() {
    connection ||= new Promise((resolve, reject) => {
      const req = indexedDB.open("isearch_bench", 2);
      req.onupgradeneeded = () => {
        Object.entries(STORES).forEach(([name, keyPath]) => {
          if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath });
        });
      };
      req.onsuccess = () => {
        // Lets another tab upgrade the database instead of waiting forever
        req.result.onversionchange = () => {
          req.result.close();
          connection = null;
        };
        resolve(req.result);
      };
      req.onerror = () => {
        connection = null;
        reject(req.error);
      };
    });
    return connection;
  }

  async function run(store, method, ...args) {
    const conn = await open();
    return new Promise((resolve, reject) => {
      const tx = conn.transaction(store, method.startsWith("get") ? "readonly" : "readwrite");
      const req = tx.objectStore(store)[method](...args);
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  window.ISearchDb = { run };
})();
