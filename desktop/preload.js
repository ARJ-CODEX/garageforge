/* GarageForge preload: one narrow function, no raw IPC. Copyright (c) A.R.J. */
"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("garageForgeDesktop", Object.freeze({
  notify: (title, body) => ipcRenderer.invoke("garageforge:notify", {
    title: String(title ?? "").slice(0, 80),
    body: String(body ?? "").slice(0, 240)
  })
}));
