/** Opens the ONLYOFFICE editor on the document the in-page server holds. */
import { createFetchProxy } from "./engine/fetch";
import { handleFontSpriteRequest } from "./engine/font-sprites";
import { patchImageExport } from "./engine/image-export";
import { patchDownload, patchPrint } from "./engine/print";
import type { EditorServer } from "./engine/server";
import io, { MockSocket } from "./engine/socket";
import { API_JS, getDocumentType } from "./engine/utils";
import { createXHRProxy } from "./engine/xhr";
import { type MenuLanguage, menuLanguage, menuSwitch, storeMenuLanguage, t } from "./i18n";
import { showError } from "./save-ui";
import { addTyping } from "./typing/typing";

type EditorApi = { DocEditor: { new (id: string, config: object): unknown; version(): string } };
type EditorWindow = Window & typeof globalThis;

const editorFrame = () => document.querySelector<HTMLIFrameElement>('iframe[name="frameEditor"]')!;

function loadApi(root: string) {
  return new Promise<EditorApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = root + API_JS;
    script.onload = () => resolve((window as unknown as { DocsAPI: EditorApi }).DocsAPI);
    script.onerror = () => reject(new Error("The editor files could not be loaded"));
    document.head.append(script);
  });
}

/** Everything the editor sends to its document server is answered in the page. */
function connectServer(server: EditorServer) {
  const win = editorFrame().contentWindow as EditorWindow;
  const answer = async (request: Request) =>
    (await handleFontSpriteRequest(request)) ?? server.handleRequest(request);
  const xhr = createXHRProxy(win.XMLHttpRequest, () => win.document.baseURI);
  const fetchProxy = createFetchProxy(win);
  xhr.use(answer);
  fetchProxy.use(answer);
  Object.assign(win, { io, XMLHttpRequest: xhr, fetch: fetchProxy });
}

/** Loads the same document again with the other menus; the edits travel in the draft. */
async function switchMenus(win: Window, server: EditorServer, language: MenuLanguage) {
  const { editor } = (win as unknown as { Asc: { editor: { asc_Save(auto: boolean): void; isDocumentModified(): boolean } } }).Asc;
  try {
    // The last keys may not have left the editor yet
    for (let tries = 0; editor.isDocumentModified(); tries++) {
      if (tries === 50) throw new Error("The editor did not hand over its last changes");
      editor.asc_Save(true);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const id = await server.storeDraftNow();
    storeMenuLanguage(language);
    location.replace(`?draft=${encodeURIComponent(id)}`);
  } catch (error) {
    console.error(error);
    showError(t("The menu language could not be changed. Save your document and try again.", "ಮೆನು ಭಾಷೆ ಬದಲಿಸಲು ಆಗಲಿಲ್ಲ. ದಾಖಲೆಯನ್ನು ಉಳಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."));
  }
}

/** The menu and typing switches at the right end of the editor's status bar. */
function addSwitches(win: Window, server: EditorServer) {
  const group = win.document.createElement("div");
  group.className = "status-group";
  group.style.cssText = "display:flex;align-items:center;flex-shrink:0;padding-left:10px";
  group.append(menuSwitch(win.document, (language) => void switchMenus(win, server, language)), addTyping(win));
  // The spreadsheet's bar places its parts itself and leaves room for the zoom group
  const zoom = win.document.querySelector("#status-zoom-box");
  if (zoom) {
    zoom.prepend(group);
    win.dispatchEvent(new Event("resize"));
  } else win.document.querySelector(".statusbar")!.append(group);
}

export async function openEditor(server: EditorServer, placeholder: string) {
  MockSocket.on("connect", server.handleConnect);
  MockSocket.on("disconnect", server.handleDisconnect);
  const api = await loadApi(server.getEditorVersion().root);
  server.setClient({ buildVersion: api.DocEditor.version() });
  const doc = server.getDocument();
  await new Promise<void>((ready) => {
    new api.DocEditor(placeholder, {
      type: "desktop",
      width: "100%",
      height: "100%",
      documentType: getDocumentType(doc.fileType),
      document: {
        ...doc,
        // Said here, or the editor asks a server. PDF forms open in the PDF editor like other PDFs
        isForm: false,
        permissions: { edit: true, chat: false, rename: true, protect: true, review: true, print: true },
      },
      editorConfig: {
        lang: menuLanguage,
        region: "kn-IN",
        user: server.getUser(),
        coEditing: { mode: "fast", change: false },
        customization: {
          uiTheme: "theme-white",
          // The licence wants the origin (ONLYOFFICE) within reach: the logo leads to it
          logo: { image: `${location.origin}/nudi_logo.png`, url: `${location.origin}/about.html` },
          anonymous: { request: false },
          feedback: false,
          suggestFeature: false,
          help: false,
          plugins: false,
        },
      },
      events: {
        onAppReady: () => connectServer(server),
        onDocumentReady: () => {
          const win = editorFrame().contentWindow!;
          patchImageExport(win, (format) => server.expectImageExport(format));
          patchPrint(win, () => server.expectPrint());
          patchDownload(win, () => server.expectDownload());
          addSwitches(win, server);
          ready();
        },
        // Its presence keeps Save active and makes Ctrl+S produce a file (server.saveHandler writes it)
        onSaveDocument: () => {},
      },
    });
  });
}
