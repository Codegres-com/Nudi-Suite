/**
 * The single editor build this site ships: ONLYOFFICE 10.0.0, built from this
 * repository's sdkjs and web-apps. Replaces upstream's list of CDN versions:
 * everything is served from this site's own origin.
 */
export interface EditorVersion {
  id: string;
  /** Folder of the editor files (sdkjs, web-apps, fonts) */
  root: string;
  /** Folder of the x2t converter build */
  x2t: string;
}

const VERSION: EditorVersion = { id: "10.0", root: "/editor", x2t: "/x2t/" };

export const DEFAULT_EDITOR_VERSION = VERSION.id;
export const getEditorVersion = (_id?: string | null) => VERSION;
export const getPreferredEditorVersion = () => VERSION;
export const getActiveEditorVersion = () => VERSION;
export function setActiveEditorVersion(_version: EditorVersion) {}
