/* Reads a result page and keeps it until the PYQ app takes it.
   Made Easy is a single-page app, so the address can change without a reload:
   watch it and read the page whenever a result page shows up. */
(function () {
  function kindOf(url) {
    return /gateoverflow\.in\/quiz\/results\.php/.test(url) ? "go-results"
      : /gateoverflow\.in\/exam\/\d+/.test(url) ? "go-exam"
      : /madeeasy\.in\/prep\/mock-test-result/.test(url) ? "me-result" : null;
  }
  function parse(kind, url) {
    try {
      if (kind === "go-results") return PYQParse.goResults(document, url);
      if (kind === "go-exam") return PYQParse.goExam(document, url);
      if (kind === "me-result") return PYQParse.meResult(document, url);
    } catch (e) { return null; }
  }
  function ok(kind, r) {
    if (!r) return false;
    if (kind === "go-exam") return !!(r.linkOnly || r.rank || r.score != null);
    return r.score != null && !isNaN(r.score) && r.total != null;
  }
  function toast(msg) {
    const d = document.createElement("div");
    d.textContent = msg;
    d.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:2147483647;background:#111827;color:#fff;font:13px system-ui,sans-serif;" +
      "padding:10px 14px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:320px";
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 6000);
  }
  function keyOf(r) { return r.linkOnly ? "link|" + r.url : (r.externalId || (r.source + "|" + r.name)); }

  function save(r) {
    chrome.storage.local.get({ pending: {} }, (st) => {
      const pending = st.pending || {};
      const key = keyOf(r);
      const prev = pending[key] ? pending[key].record : {};
      const rec = Object.assign({}, prev);
      for (const k in r) if (r[k] != null && r[k] !== "" && !(Array.isArray(r[k]) && !r[k].length)) rec[k] = r[k];
      if (r.linkOnly && prev && !prev.linkOnly && Object.keys(prev).length) return;
      pending[key] = { key, record: rec, capturedAt: new Date().toISOString() };
      chrome.storage.local.set({ pending }, () => {
        if (rec.linkOnly) return;
        const what = rec.score != null ? `${rec.score}/${rec.total}` : `rank ${rec.rank}`;
        toast(`PYQ Test Sync saved ${rec.name} (${what}). Open your PYQ app to add it.`);
      });
    });
  }

  let current = null, tries = 0, timer = null;
  function start() {
    const url = location.href;
    if (url === current) return;
    current = url; tries = 0;
    clearInterval(timer);
    const kind = kindOf(url);
    if (!kind) return;
    timer = setInterval(() => {
      tries++;
      if (location.href !== url) { clearInterval(timer); return; }
      const r = parse(kind, url);
      if (ok(kind, r)) { clearInterval(timer); save(r); }
      else if (tries > 120) clearInterval(timer);   /* about a minute */
    }, 500);
  }
  start();
  setInterval(start, 1000);
})();
