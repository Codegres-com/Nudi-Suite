import { deleteDraft, listDrafts, lockDraft } from "./engine/drafts";
import { createSaver } from "./engine/save";
import { EditorServer } from "./engine/server";
import { openEditor } from "./editor";
import { menuLanguage, menuSwitch, storeMenuLanguage, t, translatePage } from "./i18n";
import { confirmDelete, downloadBlob, saveUi, showError } from "./save-ui";
import { setUpOffline } from "./offline";
import "./style.css";

type PickerWindow = Window & {
  showOpenFilePicker?: (options: object) => Promise<FileSystemFileHandle[]>;
};

const FILES = {
  Word: [".docx", ".doc", ".odt", ".rtf", ".txt"],
  Excel: [".xlsx", ".xls", ".ods", ".csv"],
  PowerPoint: [".pptx", ".ppt", ".odp"],
  PDF: [".pdf"],
};
const ALL_FILES = Object.values(FILES).flat();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

translatePage();
$("menus").append(menuSwitch(document, (language) => {
  storeMenuLanguage(language);
  location.reload();
}));

const server = new EditorServer({ getState: () => ({ name: t("Me", "ನಾನು"), plugins: "none" as const }) });
server.saveHandler = createSaver(saveUi, { download: downloadBlob });
server.onDraftStored = (id) => history.replaceState(null, "", `?draft=${encodeURIComponent(id)}`);

async function start(open: () => Promise<unknown>) {
  document.body.classList.add("busy");
  try {
    if (!(await open())) throw new Error("Nothing to open");
    // The same draft open in two tabs would overwrite itself: continue a copy
    if (!(await lockDraft(server.getDocument().key))) await lockDraft(server.forkDraft());
    document.title = `${server.getDocument().title} – ${t("Nudi Kacheri", "ನುಡಿ ಕಚೇರಿ")}`;
    document.body.classList.add("editing");
    await openEditor(server, "editor");
  } catch (error) {
    console.error(error);
    document.body.classList.remove("editing");
    showError(t("This document could not be opened.", "ಈ ದಾಖಲೆಯನ್ನು ತೆರೆಯಲು ಆಗಲಿಲ್ಲ."));
  } finally {
    document.body.classList.remove("busy");
  }
}

function openFile(file: File, handle?: FileSystemFileHandle) {
  const known = ALL_FILES.some((ext) => file.name.toLowerCase().endsWith(ext));
  if (!known) return showError(`${t("Only these kinds of files can be opened", "ಈ ಬಗೆಯ ಕಡತಗಳನ್ನು ಮಾತ್ರ ತೆರೆಯಬಹುದು")}: ${ALL_FILES.join(", ")}`);
  // With a signal the file is converted before the editor opens, so a damaged one fails here
  void start(() => server.open(file, { handle, signal: new AbortController().signal }));
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-new]"))
  button.onclick = () => void start(() => server.openNew(button.dataset.new));

$("open").onclick = async () => {
  const picker = (window as PickerWindow).showOpenFilePicker;
  if (!picker) return $("file").click();
  try {
    const [handle] = await picker({ types: [{ description: t("Documents", "ದಾಖಲೆಗಳು"), accept: { "application/octet-stream": ALL_FILES } }] });
    if (handle) openFile(await handle.getFile(), handle);
  } catch (error) {
    if ((error as Error).name !== "AbortError") throw error;
  }
};
$<HTMLInputElement>("file").accept = ALL_FILES.join();
$<HTMLInputElement>("file").onchange = (event) => {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (file) openFile(file);
};

document.addEventListener("dragover", (event) => event.preventDefault());
document.addEventListener("drop", (event) => {
  event.preventDefault();
  const file = event.dataTransfer?.files[0];
  if (file && !document.body.classList.contains("editing")) openFile(file);
});

async function showDrafts() {
  const drafts = await listDrafts();
  $("drafts").hidden = !drafts.length;
  $("draft-list").replaceChildren(
    ...drafts.map((draft) => {
      const link = document.createElement("a");
      link.href = `?draft=${encodeURIComponent(draft.id)}`;
      link.textContent = draft.title;
      const time = document.createElement("time");
      time.textContent = new Date(draft.updatedAt).toLocaleString(`${menuLanguage}-IN`, { dateStyle: "medium", timeStyle: "short" });
      const remove = document.createElement("button");
      remove.textContent = t("Delete", "ಅಳಿಸಿ");
      remove.setAttribute("aria-label", t(`Delete “${draft.title}”`, `“${draft.title}” ಅಳಿಸಿ`));
      remove.onclick = () => confirmDelete(draft.title, () => void deleteDraft(draft.id).then(showDrafts));
      const item = document.createElement("li");
      item.append(link, time, remove);
      return item;
    }),
  );
}

const draft = new URLSearchParams(location.search).get("draft");
if (draft) void start(() => server.openDraft(draft));
else {
  void setUpOffline().catch((error) => console.warn("Offline use is not available", error));
  void showDrafts().catch((error) => console.warn("Drafts are not available", error));
}
