/**
 * Builds the desktop editor interface from ../web-apps into
 * <work>/web-apps/deploy, without touching ../web-apps.
 *
 *   node scripts/build-interface.mjs
 *
 * Work folder: NUDI_BUILD_DIR, or .build. Put it on a fast disk: it holds
 * tens of thousands of small files. Reuses what an earlier run copied there;
 * pass --fresh after changing ../web-apps. --bundle-only repeats just the last step.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { minify } from "vite";

const EDITORS = ["documenteditor", "spreadsheeteditor", "presentationeditor", "pdfeditor"];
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
    });
    grunt.registerTask('file-icons', function () {
        require('./sprites/Gruntfile.js')(grunt, '../');
        grunt.task.run('svg_sprite:docformats');
    });`));

function grunt(...tasks) {
  const result = spawnSync(process.execPath, [join(build, "node_modules/grunt/bin/grunt"), ...tasks], { cwd: build, stdio: "inherit" });
  if (result.status) throw new Error(`grunt ${tasks.join(" ")} failed`);
}

/**
 * ../web-apps leaves an editor's code in hundreds of files, loaded one by one. That is slow, and the PDF
 * editor's right panel then runs before the parts it is made of. Puts them into app.js, in the right order.
 */
async function bundle(name) {
  const apps = join(work, "deploy/web-apps/apps");
  const { appDir, dir, ...options } = JSON.parse(readFileSync(join(source, `build/${name}.json`), "utf8").replace(/^\uFEFF/, "")).main.js.requirejs.options;
  const file = join(apps, name, "main/app.js");
  // Not the bundle of an earlier run
  cpSync(join(source, `apps/${name}/main/app.js`), file);
  const requirejs = createRequire(join(build, "package.json"))("requirejs");
  const code = await new Promise((resolve, reject) => requirejs.optimize({
    ...options, baseUrl: apps, name: `${name}/main/app`, optimize: "none", logLevel: 2, out: resolve,
  }, () => {}, reject));
  // Names stay as they are, as for the SDK
  const { code: small, errors } = await minify("app.js", code, { module: false, compress: false, mangle: false });
  if (errors?.length) throw new Error(`${name}: ${errors[0].message}`);
  writeFileSync(file, `/* Copyright (C) Ascensio System SIA. GNU AGPL v3. Source: web-apps */\n${small}`);
  console.log(`${name}/app.js: ${(small.length / 1e6).toFixed(1)} MB`);
}

if (!process.argv.includes("--bundle-only")) {
  // One of the common files. Without this it is made with the first editor, after they are copied
  grunt("file-icons");
  grunt("init-build-common", ...COMMON_TASKS);
  for (const name of EDITORS) grunt(`init-build-${name}`, "increment-build", "deploy-app-main");
}
for (const name of EDITORS) await bundle(name);
console.log(`Interface built in ${join(work, "deploy/web-apps")}`);
