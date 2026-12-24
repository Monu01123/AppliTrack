const HireIQConnection = (() => {
  const demoOrigin = "https://3.27.186.96.nip.io";
  const defaultApi = demoOrigin + "/api";
  const sessionKeys = ["auth_token", "refresh_token", "user", "auth_api_url", "web_synced"];
  const apiFor = (settings) => settings.custom_api_url === "https://16.179.60.162.nip.io/api"
    ? defaultApi : settings.custom_api_url || defaultApi;
  function webOrigin(api) {
    const url = new URL(api);
    if (["localhost", "127.0.0.1"].includes(url.hostname)) url.port = "5173";
    return url.origin;
  }
  return { defaultApi, apiFor, webOrigin, sessionKeys };
})();
