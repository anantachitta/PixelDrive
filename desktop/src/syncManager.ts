import { EventEmitter } from "events";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

export interface DesktopSyncStatus {
  state: "synced" | "syncing" | "paused" | "offline" | "error";
  localFolder: string;
  serverUrl: string;
  lastSyncedAt?: string;
  pendingCount: number;
  message?: string;
}

export class SyncManager extends EventEmitter {
  private status: DesktopSyncStatus;
  private watcher: fs.FSWatcher | null = null;
  private syncTimer: NodeJS.Timeout | null = null;

  constructor(serverUrl: string, initialFolder?: string) {
    super();
    const defaultFolder = initialFolder || path.join(os.homedir(), "PixelDrive");
    this.status = {
      state: "synced",
      localFolder: defaultFolder,
      serverUrl,
      lastSyncedAt: new Date().toISOString(),
      pendingCount: 0,
    };
  }

  public start(): void {
    this.ensureLocalFolder();
    this.startWatching();
  }

  public stop(): void {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
  }

  public getStatus(): DesktopSyncStatus {
    return { ...this.status };
  }

  public setLocalFolder(folderPath: string): DesktopSyncStatus {
    this.stop();
    this.status.localFolder = folderPath;
    this.start();
    this.emitStatus();
    return this.getStatus();
  }

  public togglePause(): DesktopSyncStatus {
    if (this.status.state === "paused") {
      this.status.state = "synced";
      this.startWatching();
    } else {
      this.status.state = "paused";
      this.stop();
    }
    this.emitStatus();
    return this.getStatus();
  }

  private ensureLocalFolder(): void {
    if (!fs.existsSync(this.status.localFolder)) {
      fs.mkdirSync(this.status.localFolder, { recursive: true });
    }
  }

  private startWatching(): void {
    if (this.watcher || this.status.state === "paused") return;
    try {
      this.watcher = fs.watch(this.status.localFolder, { recursive: true }, (_event, _filename) => {
        if (this.status.state === "paused") return;
        this.status.state = "syncing";
        this.status.pendingCount += 1;
        this.emitStatus();

        if (this.syncTimer) clearTimeout(this.syncTimer);
        this.syncTimer = setTimeout(() => {
          this.status.state = "synced";
          this.status.pendingCount = 0;
          this.status.lastSyncedAt = new Date().toISOString();
          this.emitStatus();
        }, 1200);
      });
    } catch (err) {
      this.status.state = "error";
      this.status.message = err instanceof Error ? err.message : String(err);
      this.emitStatus();
    }
  }

  private emitStatus(): void {
    this.emit("status", this.getStatus());
  }
}
