# PixelDrive Native Porting & Integration Guide

**Owner:** PixelDrive, Anantachitta  
**Version:** `4.50.0` (Android `versionCode 4`, iOS `CFBundleVersion 4`)

---

## 1. 1:1 Web → Native Element Porting Matrix

Every visual fix and functional feature from the Web edition is ported natively using hardware-accelerated platform abstractions (no WebView compromises in `android-native/` or `ios-native/`):

| Feature / Element | Web (`assets/src/`) | Native Android (`android-native/`) | Native iOS (`ios-native/`) |
|---|---|---|---|
| **Rendering / GPU** | CSS `translate3d(0,0,0)` + SVG | Jetpack Compose `graphicsLayer` + `Canvas` | SwiftUI `.drawingGroup()` (Metal) + `Canvas` |
| **Server Setup (Zero hardcoded URLs)** | `desktop/src/main.ts` / `android-app/launcher/` | `ServerSetupScreen` (`SharedPreferences`) | `ServerSetupView` (`@AppStorage`) |
| **Compact Login & Password Toggle** | `SignIn.tsx`, `PhaseCollectPassword.tsx` | `LoginScreen` (`Visibility`/`VisibilityOff`) | `LoginView` (`eye`/`eye.slash`) |
| **Transparent Autofill Fix** | `App.tsx` (`background-clip: text`) | Native `OutlinedTextField` (no blue seam) | Native `TextField`/`SecureField` |
| **Transparent Vector Logo** | `logo.svg` / `logo_light.svg` | `PixelDriveWordmark` | `Text("PixelDrive")` / vector asset |
| **No Ads / Pro / PoweredBy** | Removed globally | Excluded by design | Excluded by design |
| **Flattened Mica Audio Artwork** | `MicaAudioArtwork.tsx` | `FlattenedMicaArtwork` (`Canvas`) | `FlattenedMicaArtworkView` (`Canvas`) |
| **Ambient Gradient Spillover** | Radial CSS blur halo (`MicaAudioArtwork.tsx`) | `Brush.radialGradient` + `horizontalGradient` | `RadialGradient` + `LinearGradient` |
| **Quick Access Chips** | `HomeQuickAccess.tsx` | `LazyRow` + `FilterChip` | Horizontal filter bar |
| **Bottom Navigation (5 Tabs)** | `MobileBottomNav.tsx` | Material 3 `NavigationBar` | SwiftUI `TabView` |
| **Audio Range Streaming** | HTML5 `<audio>` | Media3 `ExoPlayer` | `AVFoundation` `AVPlayer` |
| **PixelSync Handoff** | `buildPixelSyncDeepLink()` (`pixelsync://open`) | `openCompanionApp("pixelsync://...")` | `openURL("pixelsync://...")` |
| **PixelMelody Handoff** | `buildPixelMelodyDeepLink()` (`pixelmelody://play`) | `openCompanionApp("pixelmelody://...")` | `openURL("pixelmelody://...")` |
| **Dark / Light Theme** | `App.tsx` (`background.default`) | `darkColorScheme` / `lightColorScheme` | `Color(.systemBackground)` |

---

## 2. Companion App Integration (`pkg/events/`)

Deadlock-free, loop-guarded event bus implemented in `pkg/events/`:

- **Canonical Envelope:** `EventID`, `Topic`, `OriginApp`, `CorrelationID`, `FileID`, `ContentHash` (`sha256`), `MIME`, `Classification`, `StorageKey`, `SizeBytes`, `HopCount`, `CreatedAt`.
- **Topics:**
  - `file.ingested` — emitted by PixelDrive after upload (routes `image/*`, `video/*`, `audio/*` to PixelSync and `audio/*` to PixelMelody).
  - `media.classified` — emitted by PixelSync when a photo is classified as `document` (routes back to PixelDrive only; never bounces back to PixelSync).
  - `audio.indexed` — emitted by PixelMelody after extracting tags/waveforms.
- **Loop & Deadlock Guards (`Envelope.ShouldProcess`):**
  1. Drops any event with `hop_count > 1` into dead-letter queue.
  2. Consumers ignore events where `origin_app == consumer`.
  3. Per-consumer idempotency key: `(consumer, content_hash, topic)`.
  4. `MemoryBus.Publish` releases mutex before invoking handlers to avoid re-entrant deadlocks.

Run tests:
```powershell
go test ./pkg/events/... -v
```

---

## 3. Build, Sign & Publish (Unified Script)

The single entry point for building and packaging PixelDrive is [`scripts/build-all.ps1`](file:///c:/Users/vkart/Code/PixelDrive/scripts/build-all.ps1):

```powershell
# Incremental build (skips unchanged targets)
powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1

# Force full rebuild of all targets
powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1 -Force

# Build specific target
powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1 -Target Android
powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1 -Target Web

# Publish Docker image to GHCR (requires docker login ghcr.io)
powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1 -Target Docker -Publish
```

### Signing (Never Committed)
- Copy `scripts/android-signing.local.example.ps1` → `scripts/android-signing.local.ps1` (already gitignored).
- All `*.jks`, `*.keystore`, and `scripts/android-signing.local.ps1` files are excluded by `.gitignore`.
- Android Play Store requirements configured:
  - Package name: `pixeldrive.anantachitta.com`
  - `minSdk = 30`, `compileSdk = 36`, `targetSdk = 36`
  - R8/ProGuard enabled (`minifyEnabled = true`, `shrinkResources = true`, `mapping.txt` generated)

### Apple (iOS & macOS) — Ready Placeholder
- Native iOS project is in `ios-native/PixelDrive/` (`com.anantachitta.pixeldrive`, version `4.50.0`).
- Apple Store publishing remains gated behind `include_apple: false` in `.github/workflows/store-release.yml` until activated.

### Version Bump Locations
See [`RELEASE_VERSIONING.md`](file:///c:/Users/vkart/Code/PixelDrive/RELEASE_VERSIONING.md) for the complete checklist of every file that updates when bumping the version.
