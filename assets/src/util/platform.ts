export interface DesktopSyncStatus {
  state: "synced" | "syncing" | "paused" | "offline" | "error";
  localFolder: string;
  serverUrl: string;
  lastSyncedAt?: string;
  pendingCount: number;
  message?: string;
}

export interface PixelDriveDesktopBridge {
  isDesktop: true;
  platform: string;
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  getSyncStatus: () => Promise<DesktopSyncStatus>;
  togglePauseSync: () => Promise<DesktopSyncStatus>;
  selectSyncFolder: () => Promise<string | null>;
  openSyncFolder: () => Promise<void>;
  onSyncStatusChange: (cb: (status: DesktopSyncStatus) => void) => () => void;
}

declare global {
  interface Window {
    pixeldriveDesktop?: PixelDriveDesktopBridge;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

export const isDesktopApp = (): boolean => Boolean(typeof window !== "undefined" && window.pixeldriveDesktop?.isDesktop);

export const isAndroidApp = (): boolean =>
  Boolean(
    typeof window !== "undefined" &&
      (window.Capacitor?.isNativePlatform?.() || window.Capacitor?.getPlatform?.() === "android"),
  );

export const getDesktopBridge = (): PixelDriveDesktopBridge | undefined =>
  typeof window !== "undefined" ? window.pixeldriveDesktop : undefined;
