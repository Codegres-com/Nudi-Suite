import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";

/**
 * "Local only", enforced by the browser: pages (the editor's frame included)
 * may only talk to this site. Keep in step with public/_headers.
 */
const headers = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data: blob:",
    "connect-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "frame-src 'self' blob:",
    "form-action 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; "),
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

/** The converter's classic worker can't contain the `export {}` TypeScript leaves in it. */
const classicWorker: Plugin = {
  name: "classic-worker",
  apply: "serve",
  enforce: "post",
  transform: (code, id) =>
    id.includes("x2t.worker.ts") ? { code: code.replace(/^export \{\s*\};?$/m, ""), map: null } : null,
};

/** Lists the files for offline use (public/sw.js) and names the version after their contents. */
function offline(): Plugin {
  let out = "dist";
  return {
    name: "offline",
    apply: "build",
    configResolved: (config) => { out = config.build.outDir; },
    closeBundle() {
      const hash = createHash("sha256");
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(join(out).length).replaceAll("\\", "/"))
        // Not the server's own files, nor what a Kannada Word document doesn't need: editors that are
        // not offered yet, menus in other languages, the macro code editor
        .filter((path) => !/^\/(_headers|sw\.js|offline\.json)$|^\/editor\/sdkjs\/(cell|slide|visio|pdf)\/|\/locale\/(?!en\.|kn\.)|\/vendor\/monaco\//.test(path))
        .sort()
        .map((path) => {
          const data = readFileSync(join(out, path));
          hash.update(path).update(data);
          return { path: path === "/index.html" ? "/" : path, bytes: data.length };
        });
      const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
      writeFileSync(join(out, "offline.json"), JSON.stringify({ bytes, files }));
      const worker = join(out, "sw.js");
      writeFileSync(worker, readFileSync(worker, "utf8").replace("__VERSION__", hash.digest("hex").slice(0, 12)));
    },
  };
}

export default defineConfig({
  plugins: [classicWorker, offline()],
  server: {
    headers: { ...headers, "Content-Security-Policy": headers["Content-Security-Policy"].replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:5180") },
    // Generated files: restart the server after `npm run assets`
    watch: { ignored: ["**/public/editor/**", "**/.build/**"] },
  },
  preview: { headers },
});
