import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, shell, Tray } from "electron";
import * as fs from "fs";
import * as path from "path";
import { DesktopSyncStatus, SyncManager } from "./syncManager";

interface DesktopConfig {
  serverUrl?: string;
}

const configPath = () => path.join(app.getPath("userData"), "config.json");

function loadConfig(): DesktopConfig {
  try {
    const p = configPath();
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf8")) as DesktopConfig;
    }
  } catch (err) {
    console.error("[PixelDrive] Failed to read config.json:", err);
  }
  return {};
}

function saveConfig(cfg: DesktopConfig): void {
  try {
    const p = configPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(cfg, null, 2), "utf8");
  } catch (err) {
    console.error("[PixelDrive] Failed to save config.json:", err);
  }
}

function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withScheme);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("URL must start with http:// or https://");
  }
  return parsed.origin + (parsed.pathname === "/" ? "" : parsed.pathname);
}

async function testServerPing(rawUrl: string): Promise<{ ok: boolean; url?: string; version?: string; error?: string }> {
  try {
    const url = normalizeServerUrl(rawUrl);
    if (!url) return { ok: false, error: "Please enter a server URL." };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${url}/api/v4/site/ping`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, url, error: `Server responded with HTTP ${res.status}` };
    const data = (await res.json()) as { code?: number; data?: string; msg?: string };
    if (data.code !== 0) return { ok: false, url, error: data.msg || `Unexpected response code ${data.code}` };
    return { ok: true, url, version: data.data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildSetupPage(initialUrl: string, errorMessage = ""): string {
  const safeUrl = escapeHtml(initialUrl);
  const safeErr = escapeHtml(errorMessage);
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>PixelDrive - Connect to Server</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; font-family: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif;
      background: radial-gradient(circle at top right, rgba(0,120,212,0.18), transparent 45%), #111418;
      color: #e6edf3; display: flex; align-items: center; justify-content: center;
      height: 100vh; padding: 24px;
    }
    .card {
      width: 100%; max-width: 440px; padding: 32px; border-radius: 18px;
      background: rgba(27,31,36,0.92); border: 1px solid rgba(255,255,255,0.09);
      box-shadow: 0 24px 64px rgba(0,0,0,0.45);
    }
    .brand { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
    .badge {
      width: 40px; height: 40px; border-radius: 12px;
      background: linear-gradient(135deg, #0078d4, #4cc2ff);
      display: flex; align-items: center; justify-content: center;
      font-weight: 700; font-size: 20px; color: #fff;
    }
    h1 { font-size: 20px; margin: 0; font-weight: 600; }
    .sub { font-size: 13px; color: #9aa4b2; margin: 2px 0 0; }
    label { display: block; font-size: 12px; font-weight: 600; color: #c9d1d9; margin-bottom: 8px; }
    input {
      width: 100%; padding: 12px 14px; border-radius: 10px;
      border: 1px solid rgba(255,255,255,0.14); background: #0d1117; color: #fff;
      font-size: 14px; outline: none; transition: border-color 0.15s;
    }
    input:focus { border-color: #4cc2ff; }
    .err {
      margin-top: 12px; padding: 10px 12px; border-radius: 10px;
      background: rgba(244,67,54,0.12); border: 1px solid rgba(244,67,54,0.35);
      color: #ff8a80; font-size: 12px; line-height: 1.4;
      display: ${safeErr ? "block" : "none"};
    }
    button {
      margin-top: 18px; width: 100%; padding: 12px 16px; border-radius: 10px;
      border: 0; background: #0078d4; color: #fff; font-size: 14px; font-weight: 600;
      cursor: pointer; transition: background 0.15s;
    }
    button:hover { background: #106ebe; }
    button:disabled { opacity: 0.6; cursor: wait; }
    .hint { margin-top: 14px; font-size: 12px; color: #8b949e; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">
      <div class="badge">P</div>
      <div>
        <h1>PixelDrive</h1>
        <p class="sub">Connect to your PixelDrive server</p>
      </div>
    </div>
    <form id="f">
      <label for="url">Server URL</label>
      <input id="url" type="text" placeholder="https://your-server.example.com" value="${safeUrl}" autofocus required />
      <div id="err" class="err">${safeErr}</div>
      <button id="btn" type="submit">Connect</button>
    </form>
    <p class="hint">Your server URL is stored locally on this device only.</p>
  </div>
  <script>
    const f = document.getElementById('f');
    const urlInput = document.getElementById('url');
    const errEl = document.getElementById('err');
    const btn = document.getElementById('btn');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Connecting...';
      try {
        const res = await window.pixeldriveDesktop.testServerUrl(urlInput.value);
        if (!res.ok) {
          errEl.textContent = res.error || 'Could not reach PixelDrive server.';
          errEl.style.display = 'block';
          btn.disabled = false;
          btn.textContent = 'Connect';
          return;
        }
        await window.pixeldriveDesktop.setServerUrl(res.url);
      } catch (err) {
        errEl.textContent = err && err.message ? err.message : String(err);
        errEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Connect';
      }
    });
  </script>
</body>
</html>`)}`;
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let currentServerUrl = "";
const syncManager = new SyncManager("");

function showSetupScreen(errorMessage = ""): void {
  mainWindow?.loadURL(buildSetupPage(currentServerUrl, errorMessage));
  if (mainWindow && !mainWindow.isVisible()) mainWindow.show();
}

function loadServer(url: string): void {
  currentServerUrl = url;
  mainWindow?.loadURL(url).catch((err) => {
    console.error("[PixelDrive] loadURL error:", err);
    showSetupScreen(`Could not connect to ${url}: ${String(err)}`);
  });
}

function createWindow(): void {
  const prodIcon = path.join(__dirname, "..", "build-resources", "icon.png");
  const windowIcon = fs.existsSync(prodIcon) ? prodIcon : undefined;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    icon: windowIcon,
    title: "PixelDrive",
    autoHideMenuBar: true,
    backgroundColor: "#111418",
    titleBarStyle: process.platform === "win32" ? "hidden" : "default",
    ...(process.platform === "win32"
      ? {
          titleBarOverlay: {
            color: "#111418",
            symbolColor: "#e6edf3",
            height: 40,
          },
        }
      : {}),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const showWindow = () => {
    if (mainWindow && !mainWindow.isVisible()) mainWindow.show();
  };

  mainWindow.once("ready-to-show", showWindow);
  mainWindow.webContents.once("did-finish-load", showWindow);
  setTimeout(showWindow, 2500);

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDesc, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || validatedURL.startsWith("data:")) return;
    console.error(`[PixelDrive] Failed to load ${validatedURL}: ${errorCode} ${errorDesc}`);
    showSetupScreen(`Failed to load ${validatedURL}: ${errorDesc} (${errorCode})`);
  });

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  if (currentServerUrl) {
    loadServer(currentServerUrl);
  } else {
    showSetupScreen();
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
    { label: currentServerUrl || "No server configured", enabled: false },
    { type: "separator" },
    {
      label: "Open PixelDrive",
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    {
      label: "Change Server URL...",
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
        showSetupScreen();
      },
    },
    {
      label: "Reload",
      click: () => (currentServerUrl ? loadServer(currentServerUrl) : showSetupScreen()),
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
  const saved = loadConfig();
  const envUrl = process.env.PIXELDRIVE_SERVER_URL;
  if (envUrl) {
    try {
      currentServerUrl = normalizeServerUrl(envUrl);
    } catch {
      currentServerUrl = "";
    }
  } else if (saved.serverUrl) {
    try {
      currentServerUrl = normalizeServerUrl(saved.serverUrl);
    } catch {
      currentServerUrl = "";
    }
  }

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

  ipcMain.handle("server:getUrl", () => currentServerUrl);
  ipcMain.handle("server:testUrl", (_event, url: string) => testServerPing(url));
  ipcMain.handle("server:setUrl", (_event, rawUrl: string) => {
    const normalized = normalizeServerUrl(rawUrl);
    saveConfig({ ...loadConfig(), serverUrl: normalized });
    updateTrayMenu(syncManager.getStatus());
    loadServer(normalized);
    return normalized;
  });
  ipcMain.on("server:openSetup", () => showSetupScreen());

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
