import {
  app,
  BrowserWindow,
  clipboard,
  Menu,
  type ContextMenuParams,
  type MenuItemConstructorOptions,
  type WebContents,
} from "electron";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { isAppUrl, isWebUrl, openExternalLink, recoverExternalUrl } from "./links.js";
import { openAppUrl } from "./window.js";

// App-style context menu built with the OS's native menu. Nothing is
// injected into the page: Electron reports what was right-clicked (link,
// selection, editable field). Pages that render their own menu call
// preventDefault, so this one does not show there.
//
// Playlist actions (favorites, watch later) are not here: the API requires
// the site's gateway-token, so they would have to be performed by the site
// itself, e.g. through a NativeApp bridge call.

const __dirname = dirname(fileURLToPath(import.meta.url));
let popupWindow: BrowserWindow | null = null;

function animeRoute(url: string) {
  if (!isAppUrl(url)) return null;
  const match = new URL(url).pathname.match(/^\/anime\/([^/]+)(?:\/(\d+)\/(\d+))?\/?$/);
  return match ? { slug: decodeURIComponent(match[1]), episode: !!match[2] } : null;
}

function buildMenu(params: ContextMenuParams): MenuItemConstructorOptions[] {
  const items: MenuItemConstructorOptions[] = [];
  const link = params.linkURL ? recoverExternalUrl(params.linkURL) ?? params.linkURL : "";
  const anime = link ? animeRoute(link) : null;

  if (params.isEditable) {
    const flags = params.editFlags;
    items.push(
      { label: "Kes", role: "cut", enabled: flags.canCut },
      { label: "Kopyala", role: "copy", enabled: flags.canCopy },
      { label: "Yapıştır", role: "paste", enabled: flags.canPaste },
      { label: "Tümünü seç", role: "selectAll", enabled: flags.canSelectAll },
    );
  } else if (anime) {
    if (anime.episode) {
      items.push(
        { label: "Bölümü izle", click: () => openAppUrl(link) },
        {
          label: "Anime sayfasına git",
          click: () => openAppUrl(new URL(`/anime/${anime.slug}`, link).href),
        },
      );
    } else {
      items.push({ label: "Sayfaya git", click: () => openAppUrl(link) });
    }
    items.push(
      { type: "separator" },
      { label: "Bağlantıyı kopyala", click: () => clipboard.writeText(link) },
    );
  } else if (link && isWebUrl(link) && !isAppUrl(link)) {
    items.push(
      { label: "Tarayıcıda aç", click: () => openExternalLink(link) },
      { label: "Bağlantıyı kopyala", click: () => clipboard.writeText(link) },
    );
  } else if (params.selectionText.trim()) {
    items.push({ label: "Kopyala", role: "copy" });
  }

  if (params.selectionText.includes("uras")) {
    items.unshift({ label: "???", click: openEasterEgg }, { type: "separator" });
  }
  return items;
}

function openEasterEgg() {
  popupWindow = new BrowserWindow({
    frame: false,
    fullscreen: true,
  });

  popupWindow.loadFile(join(__dirname, "../assets/popup.html"));
  popupWindow.setIgnoreMouseEvents(true);
  popupWindow.setAlwaysOnTop(true, "screen-saver");
  popupWindow.on("close", (event) => {
    event.preventDefault();
  });
}

function attach(contents: WebContents) {
  contents.on("context-menu", (_event, params) => {
    const items = buildMenu(params);
    if (!items.length) return;
    const window = BrowserWindow.fromWebContents(contents) ?? undefined;
    Menu.buildFromTemplate(items).popup({ window, x: params.x, y: params.y });
  });
}

export function registerContextMenu() {
  app.on("web-contents-created", (_event, contents) => {
    if (contents.getType() === "window") attach(contents);
  });
}
