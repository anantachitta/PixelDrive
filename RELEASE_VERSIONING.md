# PixelDrive Release Versioning Checklist

Whenever you cut a new release (e.g., `4.20.0` → `4.21.0`), update or verify **every** location below so the backend binary, embedded frontend `version.json`, Docker image, Windows MSIX/AppX, and Android AAB stay in sync.

---

## 1. Automated / Build-Time Version Sources

| # | Location | Field / Line | Purpose |
|---|---|---|---|
| 1 | **Git Tag** | `vX.Y.Z` (e.g., `v4.20.0`) | Primary source of truth for `.github/workflows/docker-ghcr.yml`, `.github/workflows/store-release.yml`, and `.goreleaser.yaml`. |
| 2 | [application/constants/constants.go](application/constants/constants.go) | `var BackendVersion = "4.50.0"` | Stale upstream fallback **only** — overwritten at build time via `-ldflags "-X 'github.com/cloudreve/Cloudreve/v4/application/constants.BackendVersion=<VERSION>'"`. Leave untouched or keep matched. |
| 3 | [assets/package.json](assets/package.json) | `"version"` | Auto-updated inside `Dockerfile` via `npm version "${VERSION}" --no-git-tag-version --allow-same-version` before `npm run build` so `assets/build/version.json` matches `BackendVersion`. |

---

## 2. Files to Update on Every Release

| # | File | What to Change |
|---|---|---|
| 1 | [Dockerfile](Dockerfile) | `ARG VERSION=4.50.0` (appears in **both** `frontend-builder` and `backend-builder` stages). |
| 2 | [docker-compose.yml](docker-compose.yml) | `image: ghcr.io/anantachitta/pixeldrive:4.50.0`. |
| 3 | [scripts/build-all.ps1](scripts/build-all.ps1) | `$Config.Version = "4.50.0"`. |
| 4 | [.github/workflows/docker-ghcr.yml](.github/workflows/docker-ghcr.yml) | Fallback `BACKEND_VERSION="4.50.0"` (used when pushing to `master` without a `v*` tag). |
| 5 | [desktop/package.json](desktop/package.json) | `"version": "4.50.0"` (used by `electron-builder` for Windows NSIS/AppX/MSIX and macOS DMG/MAS). |
| 6 | [android-app/package.json](android-app/package.json) | `"version": "4.50.0"` (Capacitor Android wrapper package version). |
| 7 | [android-app/android/app/build.gradle](android-app/android/app/build.gradle) | Increment **`versionCode`** (integer, must strictly increase on every Play Store upload) and update **`versionName`**. |
| 8 | [android-native/app/build.gradle.kts](android-native/app/build.gradle.kts) | Increment **`versionCode`** (integer) and update **`versionName`** (`"4.50.0"`). |
| 9 | [android-native/app/src/main/java/pixeldrive/anantachitta/com/MainActivity.kt](android-native/app/src/main/java/pixeldrive/anantachitta/com/MainActivity.kt) | Settings screen label: `"Owner: PixelDrive, Anantachitta · v4.50.0"`. |
| 10 | [ios-native/PixelDrive/Info.plist](ios-native/PixelDrive/Info.plist) | Update **`CFBundleShortVersionString`** (`4.50.0`) and increment **`CFBundleVersion`** (integer). |
| 11 | [ios-native/PixelDrive/PixelDriveApp.swift](ios-native/PixelDrive/PixelDriveApp.swift) | Settings screen label: `"Version: 4.50.0"`. |
| 12 | `android-app/ios/App/App.xcodeproj` *(future Capacitor Apple builds)* | Update **`MARKETING_VERSION`** and increment **`CURRENT_PROJECT_VERSION`**. |

---

## 3. Release Sequence

1. Update the version numbers listed in Section 2 (plus `assets/package.json` if building locally outside Docker).
2. Commit and push to `master`.
3. Create and push the matching Git tag:
   ```bash
   git tag v4.50.0
   git push origin v4.50.0
   ```
4. Build locally or let GitHub Actions publish:
   - Local all-in-one: `powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1`
   - Local signed Native Android AAB: `powershell -ExecutionPolicy Bypass -File scripts\build-native-android.ps1`
   - Multi-arch Docker image → `ghcr.io/anantachitta/pixeldrive:<VERSION>` & `:latest` ([.github/workflows/docker-ghcr.yml](.github/workflows/docker-ghcr.yml))
   - Windows `.appx`/`.msix`/`.exe` & Android `.aab` artifacts ([.github/workflows/store-release.yml](.github/workflows/store-release.yml))
   - Apple (`mas` / `xcarchive`) remains dormant unless dispatched with `include_apple = true`.
