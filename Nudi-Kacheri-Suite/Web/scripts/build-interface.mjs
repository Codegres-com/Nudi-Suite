/**
 * Builds the desktop editor interface from ../web-apps into
 * <work>/web-apps/deploy, without touching ../web-apps.
 *
 *   node scripts/build-interface.mjs
 *
 * Work folder: NUDI_BUILD_DIR, or .build. Put it on a fast disk: it holds
 * tens of thousands of small files. Reuses what an earlier run copied there;
 * pass --fresh after changing ../web-apps.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const EDITORS = ["documenteditor"];
const SKIP = new Set([".git", "node_modules", "help", "mobile", "framework7-react"]);
const COMMON_TASKS = [
  "increment-build", "deploy-api", "deploy-apps-common", "deploy-socketio", "deploy-xregexp", "deploy-requirejs",
  "deploy-megapixel", "deploy-jquery", "deploy-underscore", "deploy-iscroll", "deploy-fetch", "deploy-es6-promise",
  "deploy-common-embed", "deploy-monaco",
];

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(web, "../web-apps");
const work = join(resolve(process.env.NUDI_BUILD_DIR ?? join(web, ".build")), "web-apps");
const build = join(work, "build");

function copy(path) {
  const to = join(work, path);
  if (existsSync(to) && !process.argv.includes("--fresh")) return;
  rmSync(to, { recursive: true, force: true });
  cpSync(join(source, path), to, { recursive: true, filter: (file) => !SKIP.has(basename(file)) });
}

mkdirSync(work, { recursive: true });
for (const path of ["build", "vendor", "apps/common", "apps/api", ...EDITORS.map((name) => `apps/${name}`)]) copy(path);

if (!existsSync(join(build, "node_modules/grunt"))) {
  execFileSync("npm ci --omit=dev --no-audit --no-fund", { cwd: build, stdio: "inherit", shell: true });
}

// Inlined into the editor page from the neighbouring sdkjs folder
mkdirSync(join(work, "../sdkjs/common"), { recursive: true });
cpSync(join(source, "../sdkjs/common/device_scale.js"), join(work, "../sdkjs/common/device_scale.js"));
// Registers ONLYOFFICE's service worker, a file only its server has
writeFileSync(join(work, "apps/common/main/lib/util/docserviceworker.js"), "");

// The image optimisers need native programs downloaded by install scripts.
// They only make icons smaller: copy the images instead.
const gruntfile = join(build, "Gruntfile.js");
const original = readFileSync(join(source, "build/Gruntfile.js"), "utf8");
const loader = "grunt.loadNpmTasks('grunt-contrib-imagemin');";
if (!original.includes(loader)) throw new Error("Gruntfile.js changed: imagemin is not loaded where expected");
writeFileSync(gruntfile, original.replace(loader, `grunt.registerMultiTask('imagemin', function () {
        this.files.forEach((file) => file.src.forEach((src) => {
            if (!grunt.file.isDir(src)) grunt.file.copy(src, file.dest);
        }));
    });`));

function grunt(...tasks) {
  const result = spawnSync(process.execPath, [join(build, "node_modules/grunt/bin/grunt"), ...tasks], { cwd: build, stdio: "inherit" });
  if (result.status) throw new Error(`grunt ${tasks.join(" ")} failed`);
}

grunt("init-build-common", ...COMMON_TASKS);
for (const name of EDITORS) grunt(`init-build-${name}`, "increment-build", "deploy-app-main");
console.log(`Interface built in ${join(work, "deploy/web-apps")}`);
