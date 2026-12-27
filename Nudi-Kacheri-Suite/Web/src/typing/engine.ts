/**
 * Turns Latin keys into Kannada as they are typed. No browser code here.
 *
 * - "nudi": the Nudi (KGP / Ka.Ga.Pa) layout. One key is one letter; `f` joins letters.
 * - "phonetic": spell the word by its sound: kannaDa → ಕನ್ನಡ.
 *
 * The Nudi tables are those of KannadaNudiEditor (KannadaKeyboardEngine.cs, Nudi 6.1).
 */
export type Layout = "nudi" | "phonetic";

/** Remove `back` characters before the caret, then insert `text`. */
export interface Change {
  back: number;
  text: string;
}

const HALANT = "\u0CCD";
const ZWNJ = "\u200C";
const ZWJ = "\u200D";
const isConsonant = (char: string | undefined) => !!char && /[\u0C95-\u0CB9\u0CDE\u0CBC]/.test(char);

const SIGNS: Record<string, string> = {
  ಅ: "", ಆ: "ಾ", ಇ: "ಿ", ಈ: "ೀ", ಉ: "ು", ಊ: "ೂ", ಋ: "ೃ", ೠ: "ೄ",
  ಎ: "ೆ", ಏ: "ೇ", ಐ: "ೈ", ಒ: "ೊ", ಓ: "ೋ", ಔ: "ೌ",
};

export const NUDI = {
  vowels: {
    a: "ಅ", A: "ಆ", i: "ಇ", I: "ಈ", u: "ಉ", U: "ಊ", R: "ಋ",
    e: "ಎ", E: "ಏ", Y: "ಐ", o: "ಒ", O: "ಓ", V: "ಔ",
  } as Record<string, string>,
  marks: { M: "ಂ", H: "ಃ" } as Record<string, string>,
  consonants: {
    k: "ಕ", K: "ಖ", g: "ಗ", G: "ಘ", Z: "ಙ", c: "ಚ", C: "ಛ", j: "ಜ", J: "ಝ", z: "ಞ",
    q: "ಟ", Q: "ಠ", w: "ಡ", W: "ಢ", N: "ಣ", t: "ತ", T: "ಥ", d: "ದ", D: "ಧ", n: "ನ",
    p: "ಪ", P: "ಫ", b: "ಬ", B: "ಭ", m: "ಮ", y: "ಯ", r: "ರ", l: "ಲ", v: "ವ",
    S: "ಶ", x: "ಷ", s: "ಸ", h: "ಹ", L: "ಳ",
  } as Record<string, string>,
  /** `X` after a letter changes it. */
  withX: { ರ: "ಱ", ಳ: "ೞ", ಋ: "ೠ", "ೃ": "ೄ", ಜ: "ಜ಼", ಫ: "ಫ಼", ಖ: "ಖ಼" } as Record<string, string>,
};

export const PHONETIC = {
  vowels: {
    a: "ಅ", aa: "ಆ", A: "ಆ", i: "ಇ", ii: "ಈ", I: "ಈ", u: "ಉ", uu: "ಊ", U: "ಊ",
    R: "ಋ", Ru: "ಋ", RU: "ೠ", e: "ಎ", ee: "ಏ", E: "ಏ", ai: "ಐ", o: "ಒ", oo: "ಓ", O: "ಓ", au: "ಔ", ou: "ಔ",
  } as Record<string, string>,
  marks: { M: "ಂ", H: "ಃ" } as Record<string, string>,
  consonants: {
    k: "ಕ", kh: "ಖ", K: "ಖ", g: "ಗ", gh: "ಘ", G: "ಘ", "~N": "ಙ",
    c: "ಚ", ch: "ಚ", C: "ಛ", Ch: "ಛ", chh: "ಛ", j: "ಜ", jh: "ಝ", J: "ಝ", "~n": "ಞ",
    T: "ಟ", Th: "ಠ", D: "ಡ", Dh: "ಢ", N: "ಣ", t: "ತ", th: "ಥ", d: "ದ", dh: "ಧ", n: "ನ",
    p: "ಪ", ph: "ಫ", P: "ಫ", f: "ಫ", b: "ಬ", bh: "ಭ", B: "ಭ", m: "ಮ",
    y: "ಯ", r: "ರ", l: "ಲ", v: "ವ", w: "ವ", sh: "ಶ", S: "ಶ", Sh: "ಷ", shh: "ಷ", s: "ಸ", h: "ಹ", L: "ಳ", z: "ಜ಼",
    x: "ಕ್ಷ", ksh: "ಕ್ಷ", kSh: "ಕ್ಷ", jn: "ಜ್ಞ", ng: "ಂಗ", nj: "ಂಜ",
  } as Record<string, string>,
};

/** Kannada for the Latin letters of one word that follow `before`. */
export function transliterate(latin: string, before = "", { vowels, marks, consonants } = PHONETIC) {
  let text = before;
  for (let at = 0; at < latin.length; ) {
    let key = "";
    for (let size = 3; size && !key; size--) {
      const part = latin.slice(at, at + size);
      if (part.length === size && (part in vowels || part in marks || part in consonants)) key = part;
    }
    // Capitals without a meaning of their own count as small letters
    const small = latin[at]!.toLowerCase();
    if (!key && small in consonants) key = small;
    if (!key && latin[at] === "^") {
      // rAj^kumAr: join without a conjunct; ^^ keeps the letters fully apart
      if (text.endsWith(HALANT)) text += ZWJ;
      else if (text.endsWith(ZWJ)) text = text.slice(0, -1) + ZWNJ;
      else text += "^";
      at += 1;
      continue;
    }
    if (!key) {
      text += latin[at++];
      continue;
    }
    if (key in vowels) {
      const vowel = vowels[key]!;
      if (text.endsWith(HALANT)) text = text.slice(0, -1) + SIGNS[vowel];
      // Backspace left a letter without its vowel: the new vowel belongs to it
      else if (!at && isConsonant(text.at(-1))) text += SIGNS[vowel];
      else text += vowel;
    } else if (key in marks) text += marks[key];
    else text += consonants[key] + HALANT;
    // A capital that was read as a small letter is still one key
    at += key.length;
  }
  return text;
}

export class TypingSession {
  layout: Layout;
  /** What the keys since the last pause produced. */
  private shown = "";
  /** Phonetic: the Latin letters of the word, and the Kannada text they follow. */
  private latin = "";
  private before = "";
  /** The last letter was closed by `a`, so a vowel key starts a new syllable. */
  private closed = false;

  constructor(layout: Layout) {
    this.layout = layout;
  }

  /** The caret moved, or something else was typed. */
  reset() {
    this.shown = this.latin = this.before = "";
    this.closed = false;
  }

  /** The editor removed one character. */
  backspace() {
    this.shown = this.shown.slice(0, -1);
    this.before = this.shown;
    this.latin = "";
    this.closed = false;
  }

  /** The change to make for a key, or null when the key is typed as it is. */
  key(key: string): Change | null {
    return this.layout === "nudi" ? this.nudi(key) : this.phonetic(key);
  }

  private phonetic(key: string): Change | null {
    if (!/^[A-Za-z~^]$/.test(key)) return null;
    // Outside a word these two are ordinary characters
    if (key === "^" && !this.shown) return null;
    this.latin += key;
    const next = transliterate(this.latin, this.before);
    let same = 0;
    while (same < next.length && next[same] === this.shown[same]) same++;
    const change = { back: this.shown.length - same, text: next.slice(same) };
    this.shown = next;
    return change;
  }

  private nudi(key: string): Change | null {
    const last = this.shown.at(-1);
    const open = isConsonant(last) && !this.closed;
    const { vowels, marks, consonants, withX } = NUDI;
    let back = 0;
    let text: string | undefined;
    let closed = false;
    if (key in vowels) {
      text = open ? SIGNS[vowels[key]!] : vowels[key];
      closed = text === "";
    } else if (key in marks) text = marks[key];
    else if (key in consonants) text = consonants[key];
    else if (key === "f" && open) text = HALANT;
    else if (key === "F" && open) text = HALANT + ZWJ;
    else if (key === "X" && last && last in withX && !this.closed) [back, text] = [1, withX[last]];
    if (text === undefined) return null;
    this.shown = this.shown.slice(0, this.shown.length - back) + text;
    this.closed = closed;
    return { back, text };
  }
}

/** Is the text after this part of a cell formula, which stays in English? Texts in quotes are not. */
export const isFormulaPart = (before: string) => before.startsWith("=") && before.split('"').length % 2 === 1;
