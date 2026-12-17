"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("chatgptDesktop", {
  platform: process.platform,
  loadState: () => ipcRenderer.invoke("state:load"),
  saveState: (state) => ipcRenderer.invoke("state:save", state),
  saveApiKey: (apiKey) => ipcRenderer.invoke("secret:saveApiKey", apiKey),
  loadApiKey: () => ipcRenderer.invoke("secret:loadApiKey"),
  exportFile: (defaultPath, content) =>
    ipcRenderer.invoke("dialog:exportFile", { defaultPath, content }),
});
