// Sign-in changes in the same SPA tab do not trigger a storage event.
let lastSyncedToken;
let syncing = false;
async function syncWebSession() {
  if (syncing || !chrome.runtime?.id) return;
  const token = localStorage.getItem("hireiq_token");
  if (lastSyncedToken === token) return;
  syncing = true;
  try {
    const message = token ? {
      action: "SYNC_AUTH", token, refreshToken: localStorage.getItem("hireiq_refresh_token"),
      user: JSON.parse(localStorage.getItem("hireiq_user")),
    } : { action: "CLEAR_WEB_AUTH", previousToken: lastSyncedToken };
    if ((await chrome.runtime.sendMessage(message))?.success) lastSyncedToken = token;
  } catch {
    // An extension reload or a partially written login is retried on the next tick.
  } finally {
    syncing = false;
  }
}
if (["https://3.27.186.96.nip.io", "http://localhost:5173", "http://127.0.0.1:5173"].includes(location.origin)) {
  syncWebSession();
  addEventListener("storage", syncWebSession);
  addEventListener("hireiq:session-changed", syncWebSession);
  setInterval(syncWebSession, 1000);
}
