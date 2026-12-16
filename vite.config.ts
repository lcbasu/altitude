import { resolve } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/**
 * Emits sw.js listing every built file, so the booth keeps working with the Wi-Fi off.
 * The cache name is a hash of the file list: each deploy gets a fresh cache.
 */
function offline(): Plugin {
  return {
    name: "altitude-offline",
    apply: "build",
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const assets = ["/", "/board.html", "/icon.svg", "/manifest.webmanifest", "/fonts/inter-var.woff2", "/fonts/hedvig-letters-serif-latin-400-normal.woff2", ...files.filter((f) => f !== "index.html" && f !== "board.html").map((f) => "/" + f)];
      let h = 0;
      for (const c of assets.join("|")) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
      const version = (h >>> 0).toString(36);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: `const CACHE = "altitude-${version}";
const ASSETS = ${JSON.stringify(assets)};
// Hosts may redirect /board.html -> /board; store a clean copy so navigations can use it.
async function put(c, url) {
  const res = await fetch(url, { cache: "reload" });
  if (!res.ok) throw new Error(url + " " + res.status);
  await c.put(url, res.redirected ? new Response(await res.blob(), { headers: res.headers }) : res);
}
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => Promise.all(ASSETS.map((u) => put(c, u)))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const key = url.pathname === "/board" ? "/board.html" : url.pathname === "/index.html" ? "/" : url.pathname;
  e.respondWith(caches.match(key).then((hit) => hit || fetch(e.request).catch(() => caches.match("/"))));
});
`,
      });
    },
  };
}

export default defineConfig({
  plugins: [offline()],
  build: {
    target: "es2022",
    rollupOptions: { input: { main: resolve(import.meta.dirname, "index.html"), board: resolve(import.meta.dirname, "board.html") } },
  },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
