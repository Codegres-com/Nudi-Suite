/** Kannada typing in the editor: takes the key before the editor sees it and gives it the Kannada text. */
import { t } from "../i18n";
import { isFormulaPart, type Layout, NUDI, PHONETIC, TypingSession } from "./engine";

type Mode = Layout | "off";
type CellEditor = { isOpened: boolean; cursorPos: number; sAutoComplete: string | null; options: { fragments: unknown } };
type EditorWindow = Window & typeof globalThis & {
  Asc: { editor: { wb?: { cellEditor?: CellEditor } } };
  AscFonts: { FontPickerByCharacter: { checkText(text: string, owner: object, done: () => void): void } };
  AscCommonExcel: { getFragmentsText(fragments: unknown): string };
  AscCommon: { g_inputContext: { emulateKeyDownApi(key: number): void; addText(text: string): void; keyPressInput: string } };
};

const NAMES: Record<Mode, string> = {
  nudi: t("Nudi (KGP)", "ನುಡಿ (KGP)"),
  phonetic: t("Phonetic", "ಧ್ವನಿ ಆಧಾರಿತ"),
  off: "English",
};
const HINTS: Record<Mode, string> = {
  nudi: "kanfnw → ಕನ್ನಡ",
  phonetic: "kannaDa → ಕನ್ನಡ",
  off: t("as on the keyboard", "ಕೀಲಿಮಣೆಯಲ್ಲಿ ಇರುವಂತೆ"),
};
/** On the button: what the keys type now. */
const buttonText = () => (mode === "off" ? "English" : `ಕ ${NAMES[mode]}`);
const STORE = "nudi-typing";

const isMode = (value: string | null): value is Mode => !!value && value in NAMES;
const stored = (key: string) => {
  const value = localStorage.getItem(key);
  return isMode(value) ? value : null;
};
let mode: Mode = stored(STORE) ?? "phonetic";
/** What Alt+K turns back on. */
let kannada: Layout = mode === "off" ? ((stored(`${STORE}-last`) as Layout | null) ?? "phonetic") : mode;

const session = new TypingSession(kannada);
const panel = () => document.querySelector<HTMLElement>("#typing")!;
let label: HTMLElement | null = null;

function setMode(next: Mode) {
  mode = next;
  if (next !== "off") session.layout = kannada = next;
  session.reset();
  localStorage.setItem(STORE, next);
  localStorage.setItem(`${STORE}-last`, kannada);
  if (label) label.textContent = buttonText();
  if (!panel().hidden) showPanel();
}

/** Text boxes where Kannada makes sense: comments, search. Not sizes, colours, links or file names. */
const isTextBox = (el: Element) =>
  el.matches("textarea, input#search-bar-text, #search-adv-text input, #search-adv-replace-text input");

/** In a formula, outside "…": names of functions and cells are in English. */
function inFormula(win: EditorWindow) {
  const cell = win.Asc.editor.wb?.cellEditor;
  return !!cell?.isOpened && isFormulaPart(win.AscCommonExcel.getFragmentsText(cell.options.fragments).slice(0, cell.cursorPos));
}

function onKey(event: KeyboardEvent, win: EditorWindow) {
  if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyK") {
    event.preventDefault();
    event.stopImmediatePropagation();
    setMode(mode === "off" ? kannada : "off");
    return;
  }
  if (["Shift", "CapsLock"].includes(event.key)) return;
  const target = event.target as HTMLElement;
  const inFormulaBar = target.id === "ce-scroll-content";
  const inDocument = target.id === "area_id" || inFormulaBar;
  if (mode === "off" || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || !(inDocument || isTextBox(target)))
    return session.reset();
  if (inDocument && inFormula(win)) return session.reset();
  if (event.key === "Backspace") return session.backspace();
  const change = event.key.length === 1 ? session.key(event.key) : null;
  if (!change) return session.reset();

  event.preventDefault();
  event.stopImmediatePropagation();
  if (!change.back && !change.text) return;
  if (inFormulaBar) {
    // An editable box: the cell follows what is put in it
    const selection = win.getSelection()!;
    const { focusNode: node, focusOffset: end } = selection;
    if (change.back && node && end >= change.back) selection.setBaseAndExtent(node, end - change.back, node, end);
    win.document.execCommand(change.text ? "insertText" : "delete", false, change.text);
    return;
  }
  if (inDocument) {
    // As the SDK's InputText does, which the PDF editor does not offer
    const input = win.AscCommon.g_inputContext;
    // A cell completed from its column has the added part selected: the first Backspace only takes that away
    const completed = win.Asc.editor.wb?.cellEditor?.sAutoComplete ? 1 : 0;
    for (let i = change.back && -completed; i < change.back; i++) input.emulateKeyDownApi(8);
    if (change.text) input.addText(change.text);
    input.keyPressInput = "";
    return;
  }
  const box = target as HTMLInputElement | HTMLTextAreaElement;
  const start = box.selectionStart ?? box.value.length;
  box.setRangeText(change.text, Math.max(0, start - change.back), box.selectionEnd ?? start, "end");
  box.dispatchEvent(new win.Event("input", { bubbles: true }));
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  return el;
}

/** The keys of the layout in use. */
function chart(layout: Layout) {
  const { vowels, marks, consonants } = layout === "nudi" ? NUDI : PHONETIC;
  const keys = new Map<string, string[]>();
  for (const [key, letter] of Object.entries({ ...vowels, ...marks, ...consonants }))
    keys.set(letter, [...(keys.get(letter) ?? []), key]);
  const list = element("dl", "", "keys");
  for (const [letter, all] of keys) {
    const item = element("div");
    item.append(element("dt", /[ಂಃ]$/.test(letter) && letter.length === 1 ? `ಅ${letter}` : letter), element("dd", all.join(" ")));
    list.append(item);
  }
  const notes = layout === "nudi"
    ? t("f joins letters: k f x → ಕ್ಷ. X makes rare letters: r X → ಱ, L X → ೞ.",
        "ಒತ್ತಕ್ಷರಕ್ಕೆ f: k f x → ಕ್ಷ. ವಿಶೇಷ ಅಕ್ಷರಗಳಿಗೆ X: r X → ಱ, L X → ೞ.")
    : t("Consonants join by themselves: strii → ಸ್ತ್ರೀ. To keep them apart, ^^: raaj^^kumaar → ರಾಜ್‌ಕುಮಾರ್.",
        "ವ್ಯಂಜನಗಳು ತಾವಾಗಿಯೇ ಸೇರುತ್ತವೆ: strii → ಸ್ತ್ರೀ. ಒತ್ತಕ್ಷರ ಬೇಡವಾದರೆ ^^: raaj^^kumaar → ರಾಜ್‌ಕುಮಾರ್.");
  return [element("p", notes), list];
}

function showPanel() {
  const choices = element("div", "", "choices");
  choices.setAttribute("role", "radiogroup");
  choices.setAttribute("aria-label", t("Typing", "ಟೈಪಿಂಗ್ ವಿಧಾನ"));
  for (const name of ["phonetic", "nudi", "off"] as const) {
    const option = element("label");
    const input = element("input");
    input.type = "radio";
    input.name = "typing";
    input.checked = name === mode;
    input.onchange = () => setMode(name);
    option.append(input, element("strong", NAMES[name]), element("small", HINTS[name]));
    choices.append(option);
  }
  const close = element("button", t("Close", "ಮುಚ್ಚಿ"));
  close.onclick = () => (panel().hidden = true);
  const head = element("header");
  head.append(element("h2", t("Kannada typing", "ಕನ್ನಡ ಟೈಪಿಂಗ್")), close);
  panel().replaceChildren(head, choices, element("p", "Alt+K: ಕನ್ನಡ ↔ English"), ...(mode === "off" ? [] : chart(mode)));
  panel().hidden = false;
}

/** Starts listening for keys and returns the typing button for the status bar. */
export function addTyping(frame: Window) {
  const win = frame as EditorWindow;
  win.addEventListener("keydown", (event) => onKey(event, win), true);
  win.addEventListener("pointerdown", () => {
    session.reset();
    panel().hidden = true;
  }, true);

  // The formula bar loses the caret if the Kannada font arrives after the first letter
  if (win.Asc.editor.wb?.cellEditor) win.AscFonts.FontPickerByCharacter.checkText("ಕ", {}, () => {});

  const doc = win.document;
  const button = doc.createElement("button");
  button.type = "button";
  button.id = "nudi-typing";
  button.title = t("Kannada typing (Alt+K)", "ಕನ್ನಡ ಟೈಪಿಂಗ್ (Alt+K)");
  button.style.cssText = "height:100%;padding:0 10px;border:0;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap";
  label = doc.createElement("span");
  label.textContent = buttonText();
  button.append("⌨ ", label);
  // The document keeps the caret
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => showPanel());
  return button;
}
