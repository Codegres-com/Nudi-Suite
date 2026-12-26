/** Reads locale/kn.txt: "English = Kannada" lines, as a map from the English text in small letters. */
export function readDictionary(text) {
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf("=");
    if (line.startsWith("#") || at < 1) continue;
    map.set(line.slice(0, at).toLowerCase(), line.slice(at + 1));
  }
  return map;
}
