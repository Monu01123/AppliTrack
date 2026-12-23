const api = new URL(process.env.HIREIQ_API_ORIGIN?.trim() || "https://16.179.60.162.nip.io");
if (api.protocol !== "https:" || api.pathname !== "/" || api.search || api.hash || api.username || api.password) {
  throw new Error("HIREIQ_API_ORIGIN must be an HTTPS origin with no path, query, or credentials.");
}

export const config = {
  rewrites: [
    { source: "/api/(.*)", destination: `${api.origin}/api/$1` },
    { source: "/(.*)", destination: "/index.html" },
  ],
};
