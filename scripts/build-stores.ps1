param(
  [ValidateSet("All", "Windows", "Android", "Apple")]
  [string]$Target = "All",
  [switch]$SkipWebBuild
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

if (-not $SkipWebBuild) {
  Write-Host "==> Building shared web UI (assets/build)..." -ForegroundColor Cyan
  npm.cmd --prefix "$Root\assets" install --legacy-peer-deps
  npm.cmd --prefix "$Root\assets" run build
}

if ($Target -eq "All" -or $Target -eq "Windows") {
  Write-Host "==> Building Windows Desktop (NSIS + Microsoft Store AppX/MSIX)..." -ForegroundColor Cyan
  npm.cmd --prefix "$Root\desktop" install
  npm.cmd --prefix "$Root\desktop" run dist:win:all
  Write-Host "Windows packages ready in: $Root\desktop\release" -ForegroundColor Green
}

if ($Target -eq "All" -or $Target -eq "Android") {
  Write-Host "==> Preparing Android Play Store bundle (AAB)..." -ForegroundColor Cyan
  npm.cmd --prefix "$Root\android-app" install
  if (-not (Test-Path "$Root\android-app\android")) {
    Push-Location "$Root\android-app"
    npx.cmd cap add android
    Pop-Location
  }
  Push-Location "$Root\android-app"
  npx.cmd capacitor-assets generate --android --assetPath resources
  npx.cmd cap sync android
  if (Test-Path "$Root\android-app\android\gradlew.bat") {
    & "$Root\android-app\android\gradlew.bat" -p "$Root\android-app\android" bundleRelease
    Write-Host "Android AAB ready in: $Root\android-app\android\app\build\outputs\bundle\release" -ForegroundColor Green
  }
  Pop-Location
}

if ($Target -eq "Apple") {
  if (-not $IsMacOS) {
    Write-Warning "Apple App Store builds (macOS MAS & iOS Xcode archive) must run on macOS with Xcode installed, or via GitHub Actions (store-release.yml with include_apple=true)."
  } else {
    Write-Host "==> Building macOS Store (MAS) & syncing Capacitor iOS..." -ForegroundColor Cyan
    npm.cmd --prefix "$Root\desktop" install
    npm.cmd --prefix "$Root\desktop" run dist:mac:store
    npm.cmd --prefix "$Root\android-app" install
    Push-Location "$Root\android-app"
    if (-not (Test-Path "$Root\android-app\ios")) { npx.cmd cap add ios }
    npx.cmd capacitor-assets generate --ios --assetPath resources
    npx.cmd cap sync ios
    Pop-Location
  }
}
