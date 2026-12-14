/* Runs on the PYQ app's page and hands it the saved results. */
(function () {
  const ORIGIN = location.origin;
  function send() {
    chrome.storage.local.get({ pending: {} }, (st) => {
      const items = Object.values(st.pending || {});
      if (items.length) window.postMessage({ type: "pyq-ext-results", items }, ORIGIN);
    });
  }
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== ORIGIN || !e.data || typeof e.data !== "object") return;
    if (e.data.type === "pyq-app-ready") { window.postMessage({ type: "pyq-ext-hello" }, ORIGIN); send(); }
    if (e.data.type === "pyq-app-ack" && Array.isArray(e.data.keys)) {
      chrome.storage.local.get({ pending: {} }, (st) => {
        const pending = st.pending || {};
        e.data.keys.forEach(k => delete pending[k]);
        chrome.storage.local.set({ pending, lastSync: new Date().toISOString() });
      });
    }
  });
  chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.pending) send(); });
})();
