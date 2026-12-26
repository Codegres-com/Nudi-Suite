import { t } from "./i18n";
import type { SaveAnswer, SaveUi } from "./engine/save";

const bar = () => document.querySelector<HTMLElement>("#notice")!;
let hideTimer = 0;

function show(text: string, buttons: [label: string, onClick: () => void][] = []) {
  window.clearTimeout(hideTimer);
  const message = document.createElement("span");
  message.textContent = text;
  const actions = buttons.map(([label, onClick]) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = () => {
      bar().hidden = true;
      onClick();
    };
    return button;
  });
  bar().replaceChildren(message, ...actions);
  bar().hidden = false;
  if (!buttons.length) hideTimer = window.setTimeout(() => (bar().hidden = true), 4000);
}

export function downloadBlob(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export const saveUi: SaveUi = {
  ask: (question, name) =>
    new Promise<SaveAnswer>((resolve) => {
      const cancel: [string, () => void] = [t("Cancel", "ರದ್ದು"), () => resolve("no")];
      if (question === "conflict") {
        show(t(`“${name}” was changed elsewhere. Save over it?`, `“${name}” ಬೇರೆಡೆ ಬದಲಾಗಿದೆ. ಅದರ ಮೇಲೆ ಉಳಿಸಬೇಕೇ?`), [
          [t("Save over it", "ಮೇಲೆ ಉಳಿಸಿ"), () => resolve("yes")],
          [t("Save under another name", "ಬೇರೆ ಹೆಸರಿನಲ್ಲಿ ಉಳಿಸಿ"), () => resolve("save-as")],
          cancel,
        ]);
      } else {
        show(t(`Save “${name}” on this device?`, `“${name}” ಕಡತವನ್ನು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಬೇಕೇ?`), [[t("Save", "ಉಳಿಸಿ"), () => resolve("yes")], cancel]);
      }
    }),
  saved: (name) => show(t(`“${name}” is saved`, `“${name}” ಉಳಿಸಲಾಗಿದೆ`)),
  kept: (name, download) =>
    show(
      t(`“${name}” is a draft in this browser, not saved as a file.`, `“${name}” ಕರಡಾಗಿ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿದೆ, ಕಡತವಾಗಿ ಉಳಿಸಿಲ್ಲ.`),
      [[t("Download", "ಡೌನ್‌ಲೋಡ್"), download], [t("Close", "ಮುಚ್ಚಿ"), () => {}]],
    ),
  failed: (name) => showError(t(`“${name}” could not be saved.`, `“${name}” ಉಳಿಸಲು ಆಗಲಿಲ್ಲ.`)),
};

export const confirmDelete = (title: string, remove: () => void) =>
  show(
    t(`Delete the draft “${title}”? This can't be undone.`, `“${title}” ಕರಡನ್ನು ಅಳಿಸಬೇಕೇ? ಇದನ್ನು ಮರಳಿ ಪಡೆಯಲು ಆಗುವುದಿಲ್ಲ.`),
    [[t("Delete", "ಅಳಿಸಿ"), remove], [t("Cancel", "ರದ್ದು"), () => {}]],
  );

export const showError = (text: string) => show(text, [[t("OK", "ಸರಿ"), () => {}]]);
