import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readDictionary } from "../scripts/dictionary.mjs";

const text = readFileSync(new URL("../locale/kn.txt", import.meta.url), "utf8");

test("menu dictionary: placeholders and edge spaces match the English text", () => {
  const marks = (s) => (s.match(/\{\d\}|%\d|<[^>]+>/g) ?? []).sort().join();
  for (const [english, kannada] of readDictionary(text)) {
    assert.ok(kannada.trim(), english);
    assert.equal(marks(kannada), marks(english), english);
    assert.equal(kannada.endsWith(" "), english.endsWith(" "), english);
  }
});

test("menu dictionary: no text is listed twice", () => {
  const keys = text.split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => l.split("=")[0].toLowerCase());
  assert.deepEqual(keys.filter((key, at) => keys.indexOf(key) !== at), []);
});
