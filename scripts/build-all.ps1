<#
.SYNOPSIS
  Unified build, package, and publish script for PixelDrive
  Owner: PixelDrive, Anantachitta

.EXAMPLES
  .\scripts\build-all.ps1                           # Build Web + Backend + Docker + Windows (AppX/MSIX) + Android (AAB)
  .\scripts\build-all.ps1 -Target Web               # Build Web UI (assets/build) only
  .\scripts\build-all.ps1 -Target Windows           # Build Windows Desktop (NSIS + AppX/MSIX)
  .\scripts\build-all.ps1 -Target Android           # Build Android Play Store AAB
  .\scripts\build-all.ps1 -Target Docker -Publish   # Build & push Docker image to GHCR
  .\scripts\build-all.ps1 -Target Apple             # Placeholder: macOS (MAS) & iOS (xcarchive) — build only, no publish
  .\scripts\build-all.ps1 -IncludeApple             # Include Apple placeholders alongside All
#>

param(
  [ValidateSet("All", "Web", "Backend", "Docker", "Windows", "Android", "Apple")]
  [string]$Target = "All",
  [switch]$Publish,
  [switch]$IncludeApple,
  [switch]$SkipInstall
)

# ==============================================================================
# Editable Configuration — Update values here to customize your release
# ==============================================================================
$Config = @{
  AppName          = "PixelDrive"
  Owner            = "PixelDrive, Anantachitta"
  Version          = "4.50.0"
  AndroidAppId     = "com.anantachitta.pixeldrive"
  DesktopAppId     = "com.anantachitta.pixeldrive.desktop"
  DockerRegistry   = "ghcr.io"
  DockerImage      = "ghcr.io/anantachitta/pixeldrive"
  SiteUrl          = "https://pixeldrive.anantachitta.com"
  PublishApple     = $false   # Intentionally disabled until Apple development starts
}

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Summary = [System.Collections.Generic.List[string]]::new()

function Write-Section([string]$Title) {
  Write-Host "`n============================================================" -ForegroundColor Cyan
  Write-Host "  $Title" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor Cyan
}

function Has-Command([string]$Name) {
  return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

function Record([string]$Step, [string]$Status, [string]$Detail) {
  $Summary.Add("[$Status] $Step — $Detail")
  $color = switch ($Status) {
    "OK"      { "Green" }
    "SKIPPED" { "Yellow" }
    default   { "Red" }
  }
  Write-Host "[$Status] $Step — $Detail" -ForegroundColor $color
}

$runWeb     = $Target -in @("All", "Web", "Windows", "Android")
$runBackend = $Target -in @("All", "Backend")
$runDocker  = $Target -in @("All", "Docker")
$runWindows = $Target -in @("All", "Windows")
$runAndroid = $Target -in @("All", "Android")
$runApple   = ($Target -eq "Apple") -or ($Target -eq "All" -and $IncludeApple)

Write-Host "$($Config.AppName) v$($Config.Version) · Owner: $($Config.Owner)" -ForegroundColor Magenta

# ------------------------------------------------------------------------------
# 1. Web Frontend (assets/build)
# ------------------------------------------------------------------------------
if ($runWeb) {
  Write-Section "1. Web Frontend (assets/build)"
  if (-not (Has-Command "npm.cmd")) {
    Record "Web UI" "SKIPPED" "npm.cmd not found on PATH"
  } else {
    if (-not $SkipInstall -and -not (Test-Path "$Root\assets\node_modules")) {
      npm.cmd --prefix "$Root\assets" install --legacy-peer-deps
    }
    npm.cmd --prefix "$Root\assets" run build
    Record "Web UI" "OK" "Built assets/build/"
  }
}

# ------------------------------------------------------------------------------
# 2. Go Backend Binary
# ------------------------------------------------------------------------------
if ($runBackend) {
  Write-Section "2. Go Backend Binary"
  if (-not (Has-Command "go")) {
    Record "Backend" "SKIPPED" "'go' not installed locally — built automatically in .github/workflows/docker-ghcr.yml"
  } else {
    $commit = (git -C $Root rev-parse --short HEAD 2>$null)
    if (-not $commit) { $commit = "000000" }
    $ldflags = "-s -w -X 'github.com/cloudreve/Cloudreve/v4/application/constants.BackendVersion=$($Config.Version)' -X 'github.com/cloudreve/Cloudreve/v4/application/constants.LastCommit=$commit'"
    Push-Location $Root
    go build -trimpath -ldflags $ldflags -o "$Root\pixeldrive.exe" .
    Pop-Location
    Record "Backend" "OK" "Built pixeldrive.exe"
  }
}

# ------------------------------------------------------------------------------
# 3. Docker Image (GHCR)
# ------------------------------------------------------------------------------
if ($runDocker) {
  Write-Section "3. Docker Image ($($Config.DockerImage):$($Config.Version))"
  if (-not (Has-Command "docker")) {
    Record "Docker" "SKIPPED" "'docker' not installed locally — use GitHub Actions: .github/workflows/docker-ghcr.yml"
  } else {
    $commit = (git -C $Root rev-parse --short HEAD 2>$null)
    if (-not $commit) { $commit = "000000" }
    docker build `
      --build-arg "VERSION=$($Config.Version)" `
      --build-arg "COMMIT=$commit" `
      -t "$($Config.DockerImage):$($Config.Version)" `
      -t "$($Config.DockerImage):latest" `
      $Root
    if ($Publish) {
      docker push "$($Config.DockerImage):$($Config.Version)"
      docker push "$($Config.DockerImage):latest"
      Record "Docker" "OK" "Built and pushed $($Config.DockerImage):$($Config.Version) & :latest"
    } else {
      Record "Docker" "OK" "Built locally (pass -Publish to push to $($Config.DockerRegistry))"
    }
  }
}

# ------------------------------------------------------------------------------
# 4. Windows Desktop App (NSIS + Microsoft Store AppX/MSIX)
# ------------------------------------------------------------------------------
if ($runWindows) {
  Write-Section "4. Windows Desktop (NSIS + AppX/MSIX)"
  if (-not (Has-Command "npm.cmd")) {
    Record "Windows" "SKIPPED" "npm.cmd not found on PATH"
  } else {
    if (-not $SkipInstall -and -not (Test-Path "$Root\desktop\node_modules")) {
      npm.cmd --prefix "$Root\desktop" install --ignore-scripts
    }
    npm.cmd --prefix "$Root\desktop" run build
    try {
      npm.cmd --prefix "$Root\desktop" run dist:win:all
      Record "Windows" "OK" "Packaged NSIS & AppX/MSIX in desktop/release/"
    } catch {
      Record "Windows" "SKIPPED" "TypeScript compiled to desktop/dist/; packaging failed locally: $($_.Exception.Message)"
    }
  }
}

# ------------------------------------------------------------------------------
# 5. Android App (Google Play AAB)
# ------------------------------------------------------------------------------
if ($runAndroid) {
  Write-Section "5. Android Play Store (AAB)"
  if (-not (Has-Command "npm.cmd")) {
    Record "Android" "SKIPPED" "npm.cmd not found on PATH"
  } else {
    if (-not $SkipInstall -and -not (Test-Path "$Root\android-app\node_modules")) {
      npm.cmd --prefix "$Root\android-app" install
    }
    Push-Location "$Root\android-app"
    if (-not (Test-Path "$Root\android-app\android")) {
      npx.cmd cap add android
    }
    npx.cmd capacitor-assets generate --android --assetPath resources
    npx.cmd cap sync android
    if (Test-Path "$Root\android-app\android\gradlew.bat") {
      & "$Root\android-app\android\gradlew.bat" -p "$Root\android-app\android" bundleRelease
      Record "Android" "OK" "AAB ready in android-app/android/app/build/outputs/bundle/release/"
    } else {
      Record "Android" "SKIPPED" "Synced Capacitor project; Gradle wrapper missing"
    }
    Pop-Location
  }
}

# ------------------------------------------------------------------------------
# 6. Apple Placeholders (macOS MAS & iOS — BUILD ONLY, NO PUBLISH)
# ------------------------------------------------------------------------------
if ($runApple) {
  Write-Section "6. Apple Placeholders (macOS MAS & iOS — Publish Disabled)"
  if (-not $IsMacOS) {
    Record "Apple (macOS/iOS)" "SKIPPED" "Placeholder ready — requires macOS/Xcode or GitHub Actions (store-release.yml with include_apple=true). Publishing is disabled."
  } else {
    Write-Host "Building macOS MAS placeholder (no upload)..." -ForegroundColor Yellow
    npm.cmd --prefix "$Root\desktop" install
    npm.cmd --prefix "$Root\desktop" run dist:mac:store
    Write-Host "Syncing iOS Capacitor placeholder (no upload)..." -ForegroundColor Yellow
    npm.cmd --prefix "$Root\android-app" install
    Push-Location "$Root\android-app"
    if (-not (Test-Path "$Root\android-app\ios")) { npx.cmd cap add ios }
    npx.cmd capacitor-assets generate --ios --assetPath resources
    npx.cmd cap sync ios
    Pop-Location
    Record "Apple (macOS/iOS)" "OK" "Placeholder built locally (PublishApple=$($Config.PublishApple))"
  }
}

# ------------------------------------------------------------------------------
# Summary
# ------------------------------------------------------------------------------
Write-Section "Build Summary ($($Config.Owner))"
foreach ($line in $Summary) {
  Write-Host "  $line"
}
Write-Host ""
