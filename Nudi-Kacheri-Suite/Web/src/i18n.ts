/**
 * The language of the menus and messages: English unless Kannada was chosen.
 * What the keyboard types is a separate choice (src/typing).
 */
export type MenuLanguage = "en" | "kn";

const STORE = "nudi-menus";

export const menuLanguage: MenuLanguage = localStorage.getItem(STORE) === "kn" ? "kn" : "en";

/** Takes effect when the page is loaded again: the editor reads its texts only once. */
export const storeMenuLanguage = (language: MenuLanguage) => localStorage.setItem(STORE, language);

export const t = (english: string, kannada: string) => (menuLanguage === "kn" ? kannada : english);

/** The page is written in English; `data-kn` holds the Kannada text. */
export function translatePage() {
  document.documentElement.lang = menuLanguage;
  if (menuLanguage === "en") return;
  for (const element of document.querySelectorAll<HTMLElement>("[data-kn]")) element.textContent = element.dataset.kn!;
}

/** The "English | ಕನ್ನಡ" switch. Styled here because it is also used inside the editor's frame. */
export function menuSwitch(doc: Document, onSwitch: (language: MenuLanguage) => void) {
  const group = doc.createElement("div");
  group.id = "nudi-menus";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", t("Menu language", "ಮೆನು ಭಾಷೆ"));
  group.title = t("Menu language", "ಮೆನು ಭಾಷೆ");
  group.style.cssText = "display:inline-flex;align-items:center;white-space:nowrap";
  for (const [language, name] of [["en", "English"], ["kn", "ಕನ್ನಡ"]] as const) {
    const button = doc.createElement("button");
    const active = language === menuLanguage;
    button.type = "button";
    button.lang = language;
    button.textContent = name;
    button.setAttribute("aria-pressed", String(active));
    button.style.cssText =
      `padding:1px 7px;border:1px solid #a5281f;border-radius:${language === "en" ? "4px 0 0 4px" : "0 4px 4px 0"};` +
      `font:inherit;line-height:1.5;cursor:pointer;background:${active ? "#a5281f" : "transparent"};color:${active ? "#fff" : "#a5281f"}`;
    button.addEventListener("click", () => {
      if (!active) onSwitch(language);
    });
    group.append(button);
  }
  return group;
}
