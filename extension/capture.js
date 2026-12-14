/* Reads a result page and keeps it until the PYQ app takes it. */
(function () {
  const url = location.href;
  const kind = /gateoverflow\.in\/quiz\/results\.php/.test(url) ? "go-results"
    : /gateoverflow\.in\/exam\/\d+/.test(url) ? "go-exam"
    : /madeeasy\.in\/prep\/mock-test-result/.test(url) ? "me-result" : null;
  if (!kind) return;

  function parse() {
    try {
      if (kind === "go-results") return PYQParse.goResults(document, url);
      if (kind === "go-exam") return PYQParse.goExam(document, url);
      if (kind === "me-result") return PYQParse.meResult(document, url);
    } catch (e) { return null; }
  }
  function ok(r) {
    if (!r) return false;
    if (kind === "go-exam") return !!(r.linkOnly || r.rank || r.score != null);
    return r.score != null && r.total != null;
  }
  function toast(msg) {
    const d = document.createElement("div");
    d.textContent = msg;
    d.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:2147483647;background:#111827;color:#fff;font:13px system-ui,sans-serif;" +
      "padding:10px 14px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:320px";
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 5000);
  }
  function keyOf(r) { return r.linkOnly ? "link|" + r.url : (r.externalId || (r.source + "|" + r.name)); }

  function save(r) {
    chrome.storage.local.get({ pending: {} }, (st) => {
      const pending = st.pending || {};
      const key = keyOf(r);
      const prev = pending[key] ? pending[key].record : {};
      /* The exam page adds rank and averages to an earlier result, so merge. */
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

  let tries = 0, done = false;
  const timer = setInterval(() => {
    if (done) return;
    tries++;
    const r = parse();
    if (ok(r)) { done = true; clearInterval(timer); save(r); }
    else if (tries > 40) clearInterval(timer);
  }, 500);
})();
