import { contextBridge, ipcRenderer } from "electron";
import type { DesktopSyncStatus } from "./syncManager";

contextBridge.exposeInMainWorld("pixeldriveDesktop", {
  isDesktop: true,
  platform: process.platform,
  minimize: () => ipcRenderer.send("window:minimize"),
  maximize: () => ipcRenderer.send("window:maximize"),
  close: () => ipcRenderer.send("window:close"),
  isMaximized: () => ipcRenderer.invoke("window:isMaximized"),
  getServerUrl: () => ipcRenderer.invoke("server:getUrl"),
  setServerUrl: (url: string) => ipcRenderer.invoke("server:setUrl", url),
  testServerUrl: (url: string) => ipcRenderer.invoke("server:testUrl", url),
  openServerSetup: () => ipcRenderer.send("server:openSetup"),
  getSyncStatus: () => ipcRenderer.invoke("sync:getStatus"),
  togglePauseSync: () => ipcRenderer.invoke("sync:togglePause"),
  selectSyncFolder: () => ipcRenderer.invoke("sync:selectFolder"),
  openSyncFolder: () => ipcRenderer.invoke("sync:openFolder"),
  onSyncStatusChange: (cb: (status: DesktopSyncStatus) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: DesktopSyncStatus) => cb(status);
    ipcRenderer.on("sync:status", listener);
    return () => ipcRenderer.removeListener("sync:status", listener);
  },
});
