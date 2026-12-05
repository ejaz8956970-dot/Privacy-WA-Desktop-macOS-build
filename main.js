const { app, BrowserWindow, Menu, session, shell, dialog } = require("electron");
const path = require("path");
const fs = require("fs");

const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

let mainWin = null;
let popupWin = null;
let loadedExt = null;
let iconFile = undefined;

app.setAppUserModelId("com.privacywa.desktop");

const dataDir = app.isPackaged
  ? path.join(path.dirname(process.execPath), "user-data")
  : path.join(__dirname, "user-data");
app.setPath("userData", dataDir);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWin) {
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.focus();
    }
  });
}

function resolveExtensionPath() {
  const candidates = [
    path.join(process.resourcesPath, "extension"),
    path.join(__dirname, "extension"),
    path.join(__dirname, "..", "privacy-wa")
  ];
  for (const p of candidates) {
    if (fs.existsSync(path.join(p, "manifest.json"))) return p;
  }
  return null;
}

function detectIcon(extPath) {
  if (!extPath) return undefined;
  const preferred = [
    path.join(extPath, "icon128.png"),
    path.join(extPath, "icon48.png"),
    path.join(extPath, "icon16.png")
  ];
  for (const p of preferred) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function openSettingsPopup() {
  if (!loadedExt) {
    dialog.showErrorBox("Privacy WA", "Extension load nahi hui. Folder path check karein.");
    return;
  }
  if (popupWin && !popupWin.isDestroyed()) {
    popupWin.focus();
    return;
  }

  popupWin = new BrowserWindow({
    width: 376,
    height: 600,
    resizable: false,
    minimizable: false,
    maximizable: false,
    title: "Privacy WA Settings",
    icon: iconFile,
    parent: mainWin || undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  popupWin.loadURL("chrome-extension://" + loadedExt.id + "/popup.html");
  popupWin.on("closed", () => {
    popupWin = null;
  });
}

function forwardAltKey(key, code, keyCode) {
  if (!mainWin || mainWin.isDestroyed()) return;
  mainWin.webContents
    .executeJavaScript(
      `(() => {
        const init = {
          key: ${JSON.stringify(key)},
          code: ${JSON.stringify(code)},
          keyCode: ${keyCode},
          which: ${keyCode},
          altKey: true,
          bubbles: true,
          cancelable: true
        };
        document.dispatchEvent(new KeyboardEvent("keydown", init));
      })()`,
      true
    )
    .catch(() => {});
}

function attachShortcuts(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || !input.alt || input.control || input.meta) return;
    const k = (input.key || "").toLowerCase();
    if (k === "x") {
      event.preventDefault();
      forwardAltKey("x", "KeyX", 88);
    } else if (k === "l") {
      event.preventDefault();
      forwardAltKey("l", "KeyL", 76);
    }
  });
}

function buildMenu() {
  const template = [
    {
      label: "Privacy WA Settings",
      accelerator: "CmdOrCtrl+Shift+P",
      click: () => openSettingsPopup()
    },
    {
      label: "Reload WhatsApp",
      accelerator: "F5",
      click: () => {
        if (mainWin) mainWin.webContents.reload();
      }
    },
    {
      label: "Always on Top",
      type: "checkbox",
      checked: false,
      click: (item) => {
        if (mainWin) mainWin.setAlwaysOnTop(item.checked);
      }
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  const extPath = resolveExtensionPath();
  iconFile = detectIcon(extPath);

  if (extPath) {
    try {
      const ses = session.defaultSession;
      loadedExt = ses.extensions?.loadExtension
        ? await ses.extensions.loadExtension(extPath, { allowFileAccess: true })
        : await ses.loadExtension(extPath, { allowFileAccess: true });
    } catch (err) {
      dialog.showErrorBox("Extension Load Error", String(err));
    }
  } else {
    dialog.showErrorBox(
      "Privacy WA Missing",
      "manifest.json nahi mila. D:\\21000\\privacy-wa folder check karein."
    );
  }

  mainWin = new BrowserWindow({
    width: 1220,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "WhatsApp - Privacy WA",
    icon: iconFile,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true
    }
  });

  mainWin.webContents.setUserAgent(CHROME_UA);
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  buildMenu();
  attachShortcuts(mainWin);
  mainWin.loadURL("https://web.whatsapp.com", { userAgent: CHROME_UA });

  mainWin.on("closed", () => {
    mainWin = null;
  });
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});