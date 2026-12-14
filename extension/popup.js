chrome.storage.local.get({ pending: {}, lastSync: null }, (st) => {
  const n = Object.keys(st.pending || {}).length;
  document.getElementById("s").textContent = (n ? `${n} result${n > 1 ? "s" : ""} waiting for the app.` : "Nothing waiting.") +
    (st.lastSync ? ` Last sync: ${new Date(st.lastSync).toLocaleString()}.` : "");
});
