importScripts("connection.js");

chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (!["SYNC_AUTH", "CLEAR_WEB_AUTH"].includes(request.action) || sender.frameId !== 0 || !sender.tab) return;
  (async () => {
    const settings = await chrome.storage.local.get(["custom_api_url", "auth_api_url", "web_synced"]);
    const api = HireIQConnection.apiFor(settings);
    if (new URL(sender.url).origin !== HireIQConnection.webOrigin(api)) return false;
    if (request.action === "CLEAR_WEB_AUTH") {
      if (settings.auth_api_url === api && settings.web_synced &&
          (!request.previousToken || settings.web_synced === request.previousToken)) {
        await chrome.storage.local.remove(HireIQConnection.sessionKeys);
      }
    } else {
      if (!request.token || !request.user?.id) return false;
      await chrome.storage.local.set({
        auth_token: request.token, refresh_token: request.refreshToken || null,
        user: request.user, auth_api_url: api, web_synced: request.token,
      });
    }
    return true;
  })().then(success => respond({ success }), () => respond({ success: false }));
  return true;
});
