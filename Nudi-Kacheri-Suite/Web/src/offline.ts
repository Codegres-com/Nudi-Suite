/** "Use offline": keeps the whole site in this browser. Only in the built site; `npm run dev` has no service worker. */
import { t } from "./i18n";

const button = () => document.querySelector<HTMLButtonElement>("#offline")!;
const note = () => document.querySelector<HTMLElement>("#offline-note")!;

function showReady() {
  button().hidden = true;
  note().textContent = t("✓ Works without internet too.", "✓ ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆಯೂ ಕೆಲಸ ಮಾಡುತ್ತದೆ.");
}

async function prepare() {
  const worker = (await navigator.serviceWorker.ready).active!;
  button().disabled = true;
  // Asks the browser not to clear the site, and the drafts in it, when space runs low
  void navigator.storage?.persist?.();
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = ({ data }: MessageEvent<{ part?: number; ready?: boolean; error?: string }>) => {
    if (data.part !== undefined) note().textContent = `${t("Downloading", "ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ")}: ${Math.floor(data.part * 100)}%`;
    if (data.ready) showReady();
    if (data.error) {
      console.error(data.error);
      note().textContent = t(
        "The download did not finish. Try again to continue where it stopped.",
        "ಡೌನ್‌ಲೋಡ್ ಪೂರ್ತಿಯಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿದರೆ ನಿಂತಲ್ಲಿಂದ ಮುಂದುವರಿಯುತ್ತದೆ.",
      );
      button().disabled = false;
    }
  };
  worker.postMessage("download", [port2]);
}

export async function setUpOffline() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("/sw.js");
  document.querySelector<HTMLElement>("#offline-row")!.hidden = false;
  if (await caches.match("/offline-ready")) return showReady();
  const { bytes } = (await (await fetch("/offline.json")).json()) as { bytes: number };
  note().textContent = t(`Downloads about ${Math.round(bytes / 1e6)} MB.`, `ಸುಮಾರು ${Math.round(bytes / 1e6)} MB ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತದೆ.`);
  button().onclick = () => void prepare();
}
