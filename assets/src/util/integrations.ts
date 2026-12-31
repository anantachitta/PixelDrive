/**
 * Companion app integration helpers for PixelSync (Photos/Video/OCR)
 * and PixelMelody (Audio/Music streaming).
 *
 * Uses deep links + canonical file references (no hardcoded server hostnames,
 * no raw media copying).
 */

export interface MediaReference {
  fileId: string;
  uri: string;
  mime: string;
  serverOrigin: string;
}

export function buildPixelSyncDeepLink(ref: MediaReference): string {
  const params = new URLSearchParams({
    origin: "pixeldrive",
    server: ref.serverOrigin,
    fileId: ref.fileId,
    uri: ref.uri,
    mime: ref.mime,
  });
  return `pixelsync://open?${params.toString()}`;
}

export function buildPixelMelodyDeepLink(ref: MediaReference): string {
  const params = new URLSearchParams({
    origin: "pixeldrive",
    server: ref.serverOrigin,
    fileId: ref.fileId,
    uri: ref.uri,
    mime: ref.mime,
  });
  return `pixelmelody://play?${params.toString()}`;
}

export function isAudioMime(mime?: string, name?: string): boolean {
  if (mime && mime.toLowerCase().startsWith("audio/")) return true;
  if (!name) return false;
  return /\.(mp3|flac|wav|m4a|aac|ogg|opus|wma)$/i.test(name);
}

export function isVisualMediaMime(mime?: string, name?: string): boolean {
  if (mime && (mime.toLowerCase().startsWith("image/") || mime.toLowerCase().startsWith("video/"))) {
    return true;
  }
  if (!name) return false;
  return /\.(jpg|jpeg|png|webp|heic|heif|gif|mp4|mov|mkv|webm|avi)$/i.test(name);
}
