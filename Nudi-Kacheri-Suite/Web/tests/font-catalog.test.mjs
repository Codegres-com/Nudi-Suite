import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildCatalog, scramble } from "../scripts/font-catalog.mjs";

const font = (path) => fileURLToPath(new URL(`../../core-fonts/${path}`, import.meta.url));
const files = [
  font("lohit-kannada/Lohit-Kannada.ttf"),
  ...["regular", "bold", "italic", "bolditalic"].map((s) => font(`caladea/caladea-${s}.ttf`)),
  font("liberation/LiberationSans-Regular.ttf"),
];
const { script } = buildCatalog(files, ["Liberation Sans", "Lohit Kannada"]);
const win = {};
new Function("window", script)(win);
const infos = win.__fonts_infos;

function fallbackFor(char) {
  const code = char.codePointAt(0);
  const ranges = win.__fonts_ranges;
  for (let i = 0; i < ranges.length; i += 3) {
    if (code >= ranges[i] && code <= ranges[i + 1]) return infos[ranges[i + 2]][0];
  }
  return null;
}

test("every Kannada character in a sample falls back to Lohit Kannada", () => {
  for (const char of "ಕನ್ನಡಕ್ಷೇತ್ರಜ್ಞಾನೌಂಃ೦೧೨೩೪೫೬೭೮೯") assert.equal(fallbackFor(char), "Lohit Kannada", char);
});

test("Latin text falls back to a Latin font", () => {
  assert.equal(fallbackFor("A"), "Liberation Sans");
});

test("all four styles of a family are listed", () => {
  // [name, regular, face, italic, face, bold, face, bold italic, face]
  assert.deepEqual(infos.find(([name]) => name === "Caladea"), ["Caladea", 1, 0, 3, 0, 2, 0, 4, 0]);
});

test("selection records add up to the whole buffer", () => {
  const bin = Buffer.from(win.g_fonts_selection_bin, "base64");
  let at = 4;
  for (let i = 0; i < bin.readInt32LE(0); i++) at += bin.readInt32LE(at);
  assert.equal(at, bin.length);
});

test("scrambling twice gives the font back", () => {
  const bytes = Uint8Array.from({ length: 40 }, (_, i) => i);
  assert.deepEqual(scramble(scramble(bytes)), bytes);
});
