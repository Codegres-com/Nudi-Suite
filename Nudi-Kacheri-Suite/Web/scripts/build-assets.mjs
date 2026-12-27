/**
 * Puts the editor files the site serves into public/editor:
 * the SDK (../sdkjs), the built interface (build-interface.mjs)
 * and the fonts (../core-fonts) with their catalogue.
 *
 * ../sdkjs/deploy may hold the desktop build, whose scripts load and save through the desktop
 * program. The scripts are therefore put together here, as sdkjs/build/build.py does without
 * --desktop, and only the other files are taken from deploy.
 *
 *   node scripts/build-assets.mjs            everything
 *   node scripts/build-assets.mjs fonts      only the fonts
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { minify } from "vite";
import { buildCatalog } from "./font-catalog.mjs";
import { readDictionary } from "./dictionary.mjs";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const suite = resolve(web, "..");
const out = join(web, "public/editor");
const only = process.argv[2];

/** Editors to serve: folders of ../sdkjs/configs. The PDF editor uses the Word one and pdf/src/engine. */
const EDITORS = ["word", "cell", "slide"];
const VERSION = "10.0.0";

const FONTS = [
  "lohit-kannada/Lohit-Kannada.ttf",
  ...["Sans", "Serif", "Mono"].flatMap((f) =>
    ["Regular", "Bold", "Italic", "BoldItalic"].map((s) => `liberation/Liberation${f}-${s}.ttf`)),
  ...["Regular", "Bold", "Italic", "BoldItalic"].map((s) => `crosextra/Carlito-${s}.ttf`),
  ...["regular", "bold", "italic", "bolditalic"].map((s) => `caladea/caladea-${s}.ttf`),
  ...["", "-Bold", "-Oblique", "-BoldOblique"].map((s) => `dejavu/DejaVuSans${s}.ttf`),
  "opensans/OpenSans-Regular.ttf",
  "opensans/OpenSans-Bold.ttf",
].map((file) => join(suite, "core-fonts", file));
/** Kannada fonts kept with the site (see NOTICE.md). The "Nudi 01 e" kind have no Unicode Kannada: they show old Nudi files. */
FONTS.push(...readdirSync(join(web, "fonts")).filter((file) => file.endsWith(".ttf")).sort().map((file) => join(web, "fonts", file)));
/** Fallback order. Noto Sans Kannada draws Kannada text in any Latin font. */
const PRIORITY = ["Liberation Sans", "Noto Sans Kannada", "Lohit Kannada", "DejaVu Sans", "Liberation Serif", "Carlito"];

function need(path, hint) {
  if (!existsSync(path)) throw new Error(`Missing ${path}\n${hint}`);
  return path;
}

function copySdkFiles() {
  const from = need(join(suite, "sdkjs/deploy/sdkjs"), "Build sdkjs first (sdkjs/build).");
  cpSync(from, join(out, "sdkjs"), {
    recursive: true,
    filter: (path) => !/\.map$|sdk-all(-min)?\.js$|drawingfile_(ie|native)\.js$/.test(path),
  });
}

async function buildSdk() {
  const root = join(suite, "sdkjs");
  for (const editor of EDITORS) {
    const { sdk } = JSON.parse(readFileSync(join(root, "configs", `${editor}.json`), "utf8"));
    const read = (files) => files.map((file) => readFileSync(join(root, file), "utf8")).join("\n")
      .replace(/window\.AscCommon\.g_cProductVersion\s*=\s*"[^"]*"/g, `window.AscCommon.g_cProductVersion = "${VERSION}"`);
    const scripts = {
      "sdk-all-min.js": read(sdk.min),
      "sdk-all.js": `(function(window, undefined) {\n${read(sdk.common)}\n})(window);\n`,
    };
    mkdirSync(join(out, "sdkjs", editor), { recursive: true });
    for (const [name, source] of Object.entries(scripts)) {
      // Names stay as they are: the SDK looks some of them up by text
      const { code, errors } = await minify(name, source, { module: false, compress: false, mangle: false });
      if (errors?.length) throw new Error(`${name}: ${errors[0].message}`);
      const notice = "/* Copyright (C) Ascensio System SIA. GNU AGPL v3. Source: sdkjs */\n";
      writeFileSync(join(out, "sdkjs", editor, name), notice + code);
      console.log(`${editor}/${name}: ${(source.length / 1e6).toFixed(1)} -> ${(code.length / 1e6).toFixed(1)} MB`);
    }
  }
}

function copyInterface() {
  const work = resolve(process.env.NUDI_BUILD_DIR ?? join(web, ".build"));
  const from = need(join(work, "web-apps/deploy/web-apps"), "Run `npm run build:interface` first.");
  // The modules in main/app are in app.js and code.js already
  const modules = /[\\/]apps[\\/]\w+editor[\\/]main[\\/]app$/;
  rmSync(join(out, "web-apps"), { recursive: true, force: true });
  cpSync(from, join(out, "web-apps"), { recursive: true, filter: (file) => !modules.test(file) });
  // Asked for at each start: extra interface colours
  writeFileSync(join(out, "themes.json"), '{"themes":[]}');
}

/** kn.json for each editor: locale/kn.txt where it has the text, else English. */
function buildLocale() {
  const kannada = readDictionary(readFileSync(join(web, "locale/kn.txt"), "utf8"));
  const apps = join(out, "web-apps/apps");
  for (const app of readdirSync(apps)) {
    const folder = join(apps, app, "main/locale");
    if (!existsSync(join(folder, "en.json"))) continue;
    const texts = Object.entries(JSON.parse(readFileSync(join(folder, "en.json"), "utf8").replace(/^\uFEFF/, "")));
    const done = texts.filter(([, text]) => kannada.has(text.toLowerCase())).length;
    writeFileSync(join(folder, "kn.json"),
      JSON.stringify(Object.fromEntries(texts.map(([key, text]) => [key, kannada.get(text.toLowerCase()) ?? text]))));
    console.log(`${app}: ${done} of ${texts.length} texts in Kannada`);
  }
}

function copyFonts() {
  const { script, files, families } = buildCatalog(FONTS, PRIORITY);
  rmSync(join(out, "fonts"), { recursive: true, force: true });
  mkdirSync(join(out, "fonts"), { recursive: true });
  mkdirSync(join(out, "sdkjs/common"), { recursive: true });
  for (const { id, data } of files) writeFileSync(join(out, "fonts", id), data);
  writeFileSync(join(out, "sdkjs/common/AllFonts.js"), script);
  console.log(`fonts: ${files.length} files, ${families.length} families`);
}

const steps = { files: copySdkFiles, sdk: buildSdk, interface: copyInterface, locale: buildLocale, fonts: copyFonts };
for (const [name, step] of Object.entries(steps)) {
  if (only && only !== name) continue;
  const start = Date.now();
  await step();
  console.log(`${name} done in ${((Date.now() - start) / 1000).toFixed(1)} s`);
}
