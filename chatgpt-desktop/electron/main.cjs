"use strict";

const {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  dialog,
  globalShortcut,
  safeStorage,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const DATA_FILE = () => path.join(app.getPath("userData"), "chatgpt-desktop-state.json");
const KEY_FILE = () => path.join(app.getPath("userData"), "chatgpt-desktop-apikey.bin");

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 820,
    minHeight: 560,
    title: "ChatGPT Desktop",
    backgroundColor: "#0f1117",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.CHATGPT_DESKTOP_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle("state:load", () => {
    const file = DATA_FILE();
    if (!fs.existsSync(file)) return null;
    try {
      return JSON.parse(fs.readFileSync(file, "utf-8"));
    } catch {
      return null;
    }
  });

  ipcMain.handle("state:save", (_event, state) => {
    const file = DATA_FILE();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2), "utf-8");
    return { ok: true };
  });

  ipcMain.handle("secret:saveApiKey", (_event, apiKey) => {
    const clean = String(apiKey || "").trim();
    const file = KEY_FILE();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!clean) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
      return { ok: true, encrypted: false };
    }
    if (safeStorage.isEncryptionAvailable()) {
      fs.writeFileSync(file, safeStorage.encryptString(clean));
      return { ok: true, encrypted: true };
    }
    fs.writeFileSync(file, Buffer.from(clean, "utf-8"));
    return { ok: true, encrypted: false };
  });

  ipcMain.handle("secret:loadApiKey", () => {
    const file = KEY_FILE();
    if (!fs.existsSync(file)) return "";
    try {
      const buf = fs.readFileSync(file);
      if (safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(buf);
      }
      return buf.toString("utf-8");
    } catch {
      return "";
    }
  });

  ipcMain.handle("dialog:exportFile", async (_event, { defaultPath, content }) => {
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: defaultPath || "chatgpt-export.md",
      filters: [
        { name: "Markdown", extensions: ["md"] },
        { name: "JSON", extensions: ["json"] },
      ],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    fs.writeFileSync(res.filePath, String(content || ""), "utf-8");
    return { saved: true, path: res.filePath };
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();

  globalShortcut.register("CommandOrControl+Shift+G", () => {
    if (!mainWindow) {
      createWindow();
    } else if (mainWindow.isMinimized()) {
      mainWindow.restore();
      mainWindow.focus();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
