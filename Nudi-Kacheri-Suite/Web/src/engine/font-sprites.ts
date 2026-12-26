/**
 * The font list's previews (fonts_thumbnail*.png.bin), drawn in the browser.
 * ONLYOFFICE makes them on the server with a native tool; here each font in
 * the catalogue draws its own name once per screen scale.
 */
import { encodeRow, rowSizeForRatio } from "./font-thumbnails";
import { getActiveEditorVersion } from "./versions";

const XOR_KEY = [160, 102, 214, 32, 20, 150, 71, 250, 149, 105, 184, 80, 176, 65, 73, 72];
const sprites = new Map<number, Promise<Uint8Array<ArrayBuffer>>>();

function readList<T>(source: string, name: string): T[] {
  const start = source.indexOf("[", source.indexOf(`"${name}"`) + name.length + 2);
  return JSON.parse(source.slice(start, source.indexOf("];", start) + 1)) as T[];
}

async function drawSprite(ratio: number) {
  const root = getActiveEditorVersion().root;
  const source = await (await fetch(`${root}/sdkjs/common/AllFonts.js`)).text();
  const files = readList<string>(source, "__fonts_files");
  const rows = readList<[string, ...number[]]>(source, "__fonts_infos");
  const { width, height } = rowSizeForRatio(ratio);
  const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true })!;
  const parts = await Promise.all(
    rows.map(async ([name, ...slots], i) => {
      const index = [0, 2, 4, 6].map((slot) => slots[slot]!).find((file) => file >= 0)!;
      const bytes = new Uint8Array(await (await fetch(`${root}/fonts/${files[index]}`)).arrayBuffer());
      for (let b = 0; b < Math.min(32, bytes.length); b++) bytes[b]! ^= XOR_KEY[b % XOR_KEY.length]!;
      const face = new FontFace(`nudi-preview-${ratio}-${i}`, bytes);
      await face.load().catch(() => null);
      return { name, face };
    }),
  );
  const encoded = parts.map(({ name, face }) => {
    if (face.status === "loaded") document.fonts.add(face);
    ctx.clearRect(0, 0, width, height);
    ctx.textBaseline = "middle";
    ctx.font = `${Math.round(height * 0.5)}px "${face.family}", sans-serif`;
    ctx.fillText(name, Math.round(height * 0.7), height / 2, width - height * 1.4);
    document.fonts.delete(face);
    return encodeRow(ctx.getImageData(0, 0, width, height).data);
  });
  const out = new Uint8Array(12 + encoded.reduce((size, row) => size + row.length, 0));
  const view = new DataView(out.buffer);
  [width, height, rows.length].forEach((value, i) => view.setInt32(i * 4, value));
  let at = 12;
  for (const row of encoded) {
    out.set(row, at);
    at += row.length;
  }
  return out;
}

/** Answers the editor's request for a font preview sprite; null for others. */
export async function handleFontSpriteRequest(request: Request) {
  const match = /\/fonts_thumbnail(?:_ea)?(?:@([\d.]+)x)?\.png\.bin$/.exec(new URL(request.url).pathname);
  if (!match) return null;
  const ratio = Number(match[1] ?? 1);
  let sprite = sprites.get(ratio);
  if (!sprite) sprites.set(ratio, (sprite = drawSprite(ratio)));
  return new Response(await sprite);
}
