import assert from "node:assert/strict";
import { test } from "node:test";
import { isFormulaPart, TypingSession } from "../src/typing/engine.ts";

/** Types keys the way the editor does; "<" is Backspace. */
function type(layout, keys) {
  const session = new TypingSession(layout);
  let text = "";
  for (const key of keys) {
    if (key === "<") {
      text = text.slice(0, -1);
      session.backspace();
      continue;
    }
    const change = session.key(key);
    if (change) text = text.slice(0, text.length - change.back) + change.text;
    else {
      text += key;
      session.reset();
    }
  }
  return text;
}
const check = (layout, cases) => {
  for (const [keys, expected] of Object.entries(cases)) assert.equal(type(layout, keys), expected, keys);
};

test("Nudi (KGP) layout", () => check("nudi", {
  "kanfnawa": "ಕನ್ನಡ", "knfnw": "ಕನ್ನಡ", "karfnAqka": "ಕರ್ನಾಟಕ", "kfxEtfr": "ಕ್ಷೇತ್ರ", "jfzAna": "ಜ್ಞಾನ",
  "sftfrI": "ಸ್ತ್ರೀ", "rAxfqfr": "ರಾಷ್ಟ್ರ", "kRxfN": "ಕೃಷ್ಣ", "aMka 12, ka.": "ಅಂಕ 12, ಕ.",
  "kai": "ಕಇ", "beMgLUru": "ಬೆಂಗಳೂರು", "duHKa": "ದುಃಖ", "SfrI": "ಶ್ರೀ",
}));

test("Nudi: X changes the letter before it", () => check("nudi", {
  "rX": "ಱ", "LXi": "ೞಿ", "RX": "ೠ", "kRX": "ಕೄ", "jXU": "ಜ಼ೂ", "PXf": "ಫ಼್",
}));

test("Nudi: Backspace", () => check("nudi", { "ki<I": "ಕೀ", "kf<A": "ಕಾ", "ka<": "", "ka<i": "ಇ" }));

test("Phonetic", () => check("phonetic", {
  "kannaDa": "ಕನ್ನಡ", "karnaaTaka": "ಕರ್ನಾಟಕ", "karnATaka": "ಕರ್ನಾಟಕ", "kShEtra": "ಕ್ಷೇತ್ರ", "kshetra": "ಕ್ಷೆತ್ರ",
  "jnaana": "ಜ್ಞಾನ", "strii": "ಸ್ತ್ರೀ", "raaShTra": "ರಾಷ್ಟ್ರ", "shrii": "ಶ್ರೀ", "kRuShNa": "ಕೃಷ್ಣ",
  "beMgaLuuru": "ಬೆಂಗಳೂರು", "bengaLuuru": "ಬೆಂಗಳೂರು", "manju": "ಮಂಜು", "nanna hesaru": "ನನ್ನ ಹೆಸರು",
  "duHkha": "ದುಃಖ", "bhaarata": "ಭಾರತ", "chhatri": "ಛತ್ರಿ", "ai": "ಐ", "maisUru": "ಮೈಸೂರು", "ma~naja": "ಮಞಜ",
  "raaj^^kumaar": "ರಾಜ್\u200Cಕುಮಾರ್", "a^b": "ಅ^ಬ್", "2^3": "2^3", "Yaava": "ಯಾವ",
}));

test("Phonetic: Backspace continues the letter that is left", () => check("phonetic", {
  "ki<I": "ಕೀ", "ka<": "", "k<a": "ಕ", "nan<na": "ನನನ", "kaa<i": "ಕಿ",
}));

test("Formulas stay in English, the texts in them do not", () => {
  for (const before of ["=", "=SUM(", '=IF(A1="ಹೌದು",']) assert.equal(isFormulaPart(before), true, before);
  for (const before of ["", "ಕನ್ನಡ", "a=b", '=LEN("', '=IF(A1="ಹೌದು","']) assert.equal(isFormulaPart(before), false, before);
});
