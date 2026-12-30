# Microsoft Store (Windows App Store) Publishing Guide

## 1. Prerequisites
1. Register a **Microsoft Partner Center** developer account and reserve the app name **PixelDrive**.
2. In Partner Center → **Product Identity**, copy:
   - `Package/Identity/Name` → set `build.appx.identityName` in `desktop/package.json`
   - `Package/Identity/Publisher` (`CN=...`) → set `build.appx.publisher` in `desktop/package.json`
   - `PublisherDisplayName` → set `build.appx.publisherDisplayName`

## 2. Build the Store Package (`.appx` / `.msix`)
```powershell
# From repository root (builds assets/build + desktop AppX & NSIS):
.\scripts\build-stores.ps1 -Target Windows
```
Or directly inside `desktop/`:
```powershell
npm run dist:win:store
```
Output is written to `desktop/release/` (x64 & arm64 `.appx` packages).

## 3. Store Assets Included
`desktop/build-resources/` contains:
- `icon.png` (512×512)
- `appx/StoreLogo.png` (50×50)
- `appx/Square44x44Logo.png` (44×44)
- `appx/Square150x150Logo.png` (150×150)
- `appx/Wide310x150Logo.png` (310×150)

## 4. Partner Center Submission Checklist
- **Packages:** Upload `.appx` / `.msix` from `desktop/release/`. (Microsoft Store re-signs the package during ingestion; for sideloading, set `WIN_CSC_LINK` & `WIN_CSC_KEY_PASSWORD`).
- **Properties:** Category *Productivity*, declare `runFullTrust` capability rationale (Electron desktop sync & local folder watcher).
- **Age Ratings & Privacy Policy:** Complete IARC questionnaire and provide a public Privacy Policy URL.
- **CI/CD:** Tag a release `v*` to trigger `.github/workflows/store-release.yml` and download the `windows-store-packages` artifact.
