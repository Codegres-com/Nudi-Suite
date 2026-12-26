/** Plugins are off: upstream loads them from a third-party server. */
export const allPlugins: string[] = [];
export const featuredPlugins: string[] = [];

export function getPluginsData(_list: string[]) {
  return { url: "", pluginsData: [] as string[], autostart: [] as string[] };
}
