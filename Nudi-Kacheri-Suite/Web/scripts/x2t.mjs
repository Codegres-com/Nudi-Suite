/** The converter in Node, for the scripts that make the blank files. */
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, gunzipSync, inflateRawSync } from "node:zlib";

export const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** An uncompressed zip of { name: text or bytes }. */
export function zip(files) {
  const local = [], central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const file = Buffer.from(name), data = Buffer.from(content);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x5c21, 8); // 1 January 2026
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(file.length, 22);
    local.push(Buffer.from("PK\x03\x04"), common, file, data);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), common, tail, file);
    offset += 30 + file.length + data.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, dir, end]);
}

/** The files of a zip, as { name: bytes }. */
export function unzip(data) {
  const files = {};
  const end = data.lastIndexOf("PK\x05\x06", undefined, "latin1");
  let at = data.readUInt32LE(end + 16);
  for (let left = data.readUInt16LE(end + 10); left; left--) {
    const [method, size, nameSize, extra, comment] = [data.readUInt16LE(at + 10), data.readUInt32LE(at + 20), ...[28, 30, 32].map((o) => data.readUInt16LE(at + o))];
    const from = data.readUInt32LE(at + 42);
    const start = from + 30 + data.readUInt16LE(from + 26) + data.readUInt16LE(from + 28);
    const packed = data.subarray(start, start + size);
    files[data.toString("utf8", at + 46, at + 46 + nameSize)] = method ? inflateRawSync(packed) : packed;
    at += 46 + nameSize + extra + comment;
  }
  return files;
}

/** Starts the converter. convert("new.docx", bytes, "new.bin") gives the new file's bytes. */
export async function openConverter() {
  const work = mkdtempSync(join(tmpdir(), "nudi-blank-"));
  copyFileSync(join(web, "public/x2t/x2t.js"), join(work, "x2t.cjs"));
  writeFileSync(join(work, "x2t.wasm"), gunzipSync(readFileSync(join(web, "public/x2t/x2t.wasm.bin"))));
  const x2t = createRequire(import.meta.url)(join(work, "x2t.cjs"));
  await new Promise((done) => { x2t.onRuntimeInitialized = done; });
  x2t.FS.mkdir("/working");
  return {
    convert(from, data, to) {
      x2t.FS.writeFile(`/working/${from}`, data);
      x2t.FS.writeFile("/working/params.xml", `<?xml version="1.0" encoding="utf-8"?><TaskQueueDataConvert xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><m_sFileFrom>/working/${from}</m_sFileFrom><m_sFileTo>/working/${to}</m_sFileTo><m_bIsNoBase64>false</m_bIsNoBase64></TaskQueueDataConvert>`);
      const code = x2t.ccall("main1", "number", ["string"], ["/working/params.xml"]);
      const result = Buffer.from(x2t.FS.readFile(`/working/${to}`));
      if (code || !result.length) throw new Error(`The converter failed with code ${code}`);
      return result;
    },
    close: () => rmSync(work, { recursive: true, force: true }),
  };
}
