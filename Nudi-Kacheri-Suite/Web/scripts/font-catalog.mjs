/**
 * Builds the editor's font catalogue (sdkjs/common/AllFonts.js) without the
 * native `allfontsgen` tool. Format: core/DesktopEditor/fontengine/
 * ApplicationFontsWorker.cpp, SaveAllFontsJS.
 */
import { readFileSync } from "node:fs";

const XOR_KEY = [160, 102, 214, 32, 20, 150, 71, 250, 149, 105, 184, 80, 176, 65, 73, 72];
const MAX_CODE_POINT = 0x10ffff;

/** Web font files have their first 32 bytes XORed; applying it twice undoes it. */
export function scramble(bytes) {
  const out = Uint8Array.from(bytes);
  for (let i = 0; i < Math.min(32, out.length); i++) out[i] ^= XOR_KEY[i % XOR_KEY.length];
  return out;
}

function tablesOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = new Map();
  for (let i = 0, n = view.getUint16(4); i < n; i++) {
    const at = 12 + i * 16;
    const tag = String.fromCharCode(...bytes.subarray(at, at + 4));
    tables.set(tag, new DataView(bytes.buffer, bytes.byteOffset + view.getUint32(at + 8), view.getUint32(at + 12)));
  }
  return tables;
}

function readNames(table) {
  const strings = table.getUint16(4);
  const found = {};
  for (let i = 0, n = table.getUint16(2); i < n; i++) {
    const at = 6 + i * 12;
    const platform = table.getUint16(at);
    const language = table.getUint16(at + 4);
    const id = table.getUint16(at + 6);
    if (id !== 1 && id !== 2 && id !== 17) continue;
    const wide = platform === 3 || platform === 0;
    if (platform === 3 && language !== 0x409) continue;
    const start = strings + table.getUint16(at + 10);
    let text = "";
    for (let j = 0, len = table.getUint16(at + 8); j < len; j += wide ? 2 : 1) {
      text += String.fromCharCode(wide ? table.getUint16(start + j) : table.getUint8(start + j));
    }
    if (platform === 3 || !found[id]) found[id] = text;
  }
  return { family: found[1], style: found[17] ?? found[2] ?? "Regular" };
}

/** Every code point the font maps to a glyph (cmap formats 4 and 12). */
export function codePoints(bytes) {
  const cmap = tablesOf(bytes).get("cmap");
  const points = new Set();
  for (let i = 0, n = cmap.getUint16(2); i < n; i++) {
    const platform = cmap.getUint16(4 + i * 8);
    const encoding = cmap.getUint16(6 + i * 8);
    if (platform === 1 || (platform === 3 && encoding === 0)) continue;
    const at = cmap.getUint32(8 + i * 8);
    const format = cmap.getUint16(at);
    if (format === 12) {
      for (let g = 0, groups = cmap.getUint32(at + 12); g < groups; g++) {
        const group = at + 16 + g * 12;
        const first = cmap.getUint32(group);
        const glyph = cmap.getUint32(group + 8);
        for (let c = first; c <= cmap.getUint32(group + 4); c++) if (glyph + c - first) points.add(c);
      }
    } else if (format === 4) {
      const size = cmap.getUint16(at + 6);
      const ends = at + 14;
      const starts = ends + size + 2;
      const deltas = starts + size;
      const offsets = deltas + size;
      for (let s = 0; s < size; s += 2) {
        const start = cmap.getUint16(starts + s);
        const offset = cmap.getUint16(offsets + s);
        for (let c = start; c <= cmap.getUint16(ends + s) && c < 0xffff; c++) {
          const glyph = offset ? cmap.getUint16(offsets + s + offset + (c - start) * 2) : c;
          if (offset ? glyph : (glyph + cmap.getUint16(deltas + s)) & 0xffff) points.add(c);
        }
      }
    }
  }
  return points;
}

/** One CFontSelect record of g_fonts_selection_bin (format version 2). */
function selectRecord(font, id) {
  const os2 = font.tables.get("OS/2");
  const post = font.tables.get("post");
  const version = os2.getUint16(0);
  const chunks = [];
  const int = (v) => { const b = Buffer.alloc(4); b.writeInt32LE(v | 0); chunks.push(b); };
  const short = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff); chunks.push(b); };
  const text = (s) => { const b = Buffer.from(s, "utf8"); int(b.length); chunks.push(b); };
  text(font.family);
  int(0); // aliases
  text(id);
  int(0); // face index
  int(font.italic ? 1 : 0);
  int(font.bold ? 1 : 0);
  int(post && post.getUint32(12) ? 1 : 0);
  int(10);
  chunks.push(Buffer.from(os2.buffer, os2.byteOffset + 32, 10)); // panose
  for (let i = 0; i < 4; i++) int(os2.getUint32(42 + i * 4));
  for (let i = 0; i < 2; i++) int(version >= 1 ? os2.getUint32(78 + i * 4) : 0);
  short(os2.getUint16(4)); // weight
  short(os2.getUint16(6)); // width
  short(os2.getInt16(30)); // family class
  short(font.tables.has("CFF ") ? 2 : 1);
  short(os2.getInt16(2));
  for (const at of [68, 70, 72]) short(os2.getInt16(at));
  for (const at of [86, 88]) short(version >= 2 ? os2.getInt16(at) : 0);
  short(os2.getUint16(8)); // fsType
  const body = Buffer.concat(chunks);
  const length = Buffer.alloc(4);
  length.writeInt32LE(body.length + 4);
  return Buffer.concat([length, body]);
}

/**
 * [first, last, font row] triples: which font draws a character that the
 * text's own font lacks. The first family in `priority` that has it wins.
 */
export function buildRanges(families, rows, priority) {
  const owner = new Int16Array(MAX_CODE_POINT + 1).fill(-1);
  const rank = (name) => { const i = priority.indexOf(name); return i < 0 ? priority.length : i; };
  for (const family of [...families].sort((a, b) => rank(a.name) - rank(b.name))) {
    const row = rows.get(family.name);
    const styles = family.fonts.map((font) => font.points);
    for (const c of styles[0]) if (owner[c] < 0 && styles.every((points) => points.has(c))) owner[c] = row;
  }
  const ranges = [];
  for (let c = 0, start = 0; c <= MAX_CODE_POINT; c++) {
    if (owner[c] === owner[c + 1]) continue;
    if (owner[c] >= 0) ranges.push(start, c, owner[c]);
    start = c + 1;
  }
  return ranges;
}

/** `files`: font paths in id order. Returns AllFonts.js and the web font files. */
export function buildCatalog(files, priority) {
  const fonts = files.map((file, index) => {
    const bytes = Uint8Array.from(readFileSync(file));
    const tables = tablesOf(bytes);
    const { family, style } = readNames(tables.get("name"));
    return {
      bytes, tables, family, index,
      bold: /bold/i.test(style),
      italic: /italic|oblique/i.test(style),
      points: codePoints(bytes),
    };
  });
  const byFamily = Map.groupBy(fonts, (font) => font.family);
  const families = [...byFamily]
    .map(([name, members]) => ({ name, fonts: members }))
    .sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
  const rows = new Map(families.map((family, row) => [family.name, row]));
  const ids = files.map((_, i) => String(i).padStart(3, "0"));

  const infos = families.map(({ name, fonts: members }) => {
    const slot = (bold, italic) => members.find((f) => f.bold === bold && f.italic === italic)?.index ?? -1;
    const face = [slot(false, false), slot(false, true), slot(true, false), slot(true, true)];
    return [name, ...face.flatMap((index) => [index, 0])];
  });
  const count = Buffer.alloc(4);
  count.writeInt32LE(fonts.length);
  const selection = Buffer.concat([count, ...fonts.map((font) => selectRecord(font, ids[font.index]))]);

  const script = [
    `window["__all_fonts_js_version__"] = 2;`,
    `window["__fonts_files"] = ${JSON.stringify(ids)};`,
    `window["__fonts_infos"] = [\n${infos.map((row) => JSON.stringify(row)).join(",\n")}\n];`,
    `window["__fonts_ranges"] = [${buildRanges(families, rows, priority)}];`,
    `window["g_fonts_selection_bin"] = "${selection.toString("base64")}";`,
  ].join("\n\n") + "\n";
  return { script, families, files: fonts.map((font, i) => ({ id: ids[i], data: scramble(font.bytes) })) };
}
