import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, shell, Tray } from "electron";
import * as fs from "fs";
import * as path from "path";
import { DesktopSyncStatus, SyncManager } from "./syncManager";

const SERVER_URL = process.env.PIXELDRIVE_SERVER_URL || "http://localhost:5212";

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
const syncManager = new SyncManager(SERVER_URL);

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    frame: false,
    titleBarStyle: "hidden",
    backgroundColor: "#111418",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  const rendererIndex = path.join(__dirname, "renderer", "index.html");
  if (fs.existsSync(rendererIndex)) {
    mainWindow.loadFile(rendererIndex);
  } else {
    mainWindow.loadURL(SERVER_URL);
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

function updateTrayMenu(status: DesktopSyncStatus): void {
  if (!tray) return;
  const stateLabel =
    status.state === "synced"
      ? "Up to date"
      : status.state === "syncing"
        ? `Syncing (${status.pendingCount})...`
        : status.state === "paused"
          ? "Sync paused"
          : `Status: ${status.state}`;

  const menu = Menu.buildFromTemplate([
    { label: `PixelDrive — ${stateLabel}`, enabled: false },
    { type: "separator" },
    {
      label: "Open PixelDrive",
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    {
      label: "Open Sync Folder",
      click: () => shell.openPath(status.localFolder),
    },
    {
      label: status.state === "paused" ? "Resume Sync" : "Pause Sync",
      click: () => syncManager.togglePause(),
    },
    { type: "separator" },
    {
      label: "Quit PixelDrive",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(`PixelDrive (${stateLabel})`);
}

function createTray(): void {
  const prodIcon = path.join(__dirname, "..", "build-resources", "icon.png");
  const icon = fs.existsSync(prodIcon)
    ? nativeImage.createFromPath(prodIcon).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();
  tray = new Tray(icon);
  updateTrayMenu(syncManager.getStatus());
  tray.on("double-click", () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

app.setAsDefaultProtocolClient("pixeldrive");

app.whenReady().then(() => {
  syncManager.start();
  createWindow();
  createTray();

  syncManager.on("status", (status: DesktopSyncStatus) => {
    updateTrayMenu(status);
    mainWindow?.webContents.send("sync:status", status);
  });

  ipcMain.on("window:minimize", () => mainWindow?.minimize());
  ipcMain.on("window:maximize", () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow?.maximize();
    }
  });
  ipcMain.on("window:close", () => mainWindow?.close());
  ipcMain.handle("window:isMaximized", () => mainWindow?.isMaximized() ?? false);

  ipcMain.handle("sync:getStatus", () => syncManager.getStatus());
  ipcMain.handle("sync:togglePause", () => syncManager.togglePause());
  ipcMain.handle("sync:openFolder", async () => {
    await shell.openPath(syncManager.getStatus().localFolder);
  });
  ipcMain.handle("sync:selectFolder", async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ["openDirectory", "createDirectory"],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    syncManager.setLocalFolder(res.filePaths[0]);
    return res.filePaths[0];
  });
});

app.on("before-quit", () => {
  isQuitting = true;
  syncManager.stop();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    // Keep running in tray
  }
});
