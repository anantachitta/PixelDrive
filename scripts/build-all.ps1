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
  .\scripts\build-all.ps1 -Target Apple             # Placeholder: macOS (MAS) & iOS (xcarchive) - build only, no publish
  .\scripts\build-all.ps1 -IncludeApple             # Include Apple placeholders alongside All
#>

param(
  [ValidateSet("All", "Web", "Backend", "Docker", "Windows", "Android", "Apple")]
  [string]$Target = "All",
  [switch]$Publish,
  [switch]$IncludeApple,
  [switch]$SkipInstall,
  [switch]$Force
)

# ==============================================================================
# Editable Configuration - Update values here to customize your release
# ==============================================================================
$Config = @{
  AppName          = "PixelDrive"
  Owner            = "PixelDrive, Anantachitta"
  Version          = "4.50.0"
  AndroidAppId     = "pixeldrive.anantachitta.com"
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
  $Summary.Add("[$Status] $Step - $Detail")
  $color = switch ($Status) {
    "OK"      { "Green" }
    "SKIPPED" { "Yellow" }
    default   { "Red" }
  }
  Write-Host "[$Status] $Step - $Detail" -ForegroundColor $color
}

function Get-LatestWriteTime([string[]]$Paths) {
  $latest = [DateTime]::MinValue
  foreach ($p in $Paths) {
    if (-not (Test-Path $p)) { continue }
    $item = Get-Item $p
    if ($item.PSIsContainer) {
      $newest = Get-ChildItem -Path $p -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -notmatch '\\(node_modules|\.git|dist|build|release)\\' } |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1
      if ($newest -and $newest.LastWriteTimeUtc -gt $latest) {
        $latest = $newest.LastWriteTimeUtc
      }
    } elseif ($item.LastWriteTimeUtc -gt $latest) {
      $latest = $item.LastWriteTimeUtc
    }
  }
  return $latest
}

function Needs-Build([string]$ArtifactPath, [string[]]$SourcePaths) {
  if ($Force) { return $true }
  if (-not (Test-Path $ArtifactPath)) { return $true }
  $artifactTime = (Get-Item $ArtifactPath).LastWriteTimeUtc
  $latestSrc = Get-LatestWriteTime $SourcePaths
  return $latestSrc -gt $artifactTime
}

$runWeb     = $Target -in @("All", "Web", "Windows", "Android")
$runBackend = $Target -in @("All", "Backend")
$runDocker  = $Target -in @("All", "Docker")
$runWindows = $Target -in @("All", "Windows")
$runAndroid = $Target -in @("All", "Android")
$runApple   = ($Target -eq "Apple") -or ($Target -eq "All" -and $IncludeApple)

Write-Host "$($Config.AppName) v$($Config.Version) | Owner: $($Config.Owner)" -ForegroundColor Magenta

# ------------------------------------------------------------------------------
# 1. Web Frontend (assets/build)
# ------------------------------------------------------------------------------
if ($runWeb) {
  Write-Section "1. Web Frontend (assets/build)"
  $webSources = @("$Root\assets\src", "$Root\assets\public", "$Root\assets\index.html", "$Root\assets\package.json", "$Root\assets\vite.config.ts")
  if (-not (Needs-Build "$Root\assets\build\index.html" $webSources)) {
    Record "Web UI" "SKIPPED" "Up to date (no source changes; use -Force to rebuild)"
  } elseif (-not (Has-Command "npm.cmd")) {
    Record "Web UI" "SKIPPED" "npm.cmd not found on PATH"
  } else {
    if (-not $SkipInstall -and -not (Test-Path "$Root\assets\node_modules")) {
      npm.cmd --prefix "$Root\assets" install --legacy-peer-deps
    }
    npm.cmd --prefix "$Root\assets" run build
    if ($LASTEXITCODE -ne 0) {
      Record "Web UI" "ERROR" "vite build failed (exit code $LASTEXITCODE)"
    } else {
      Record "Web UI" "OK" "Built assets/build/"
    }
  }
}

# ------------------------------------------------------------------------------
# 2. Go Backend Binary
# ------------------------------------------------------------------------------
if ($runBackend) {
  Write-Section "2. Go Backend Binary"
  $backendSources = @("$Root\main.go", "$Root\go.mod", "$Root\application", "$Root\cmd", "$Root\ent", "$Root\inventory", "$Root\middleware", "$Root\pkg", "$Root\routers", "$Root\service", "$Root\assets\build\index.html")
  if (-not (Needs-Build "$Root\pixeldrive.exe" $backendSources)) {
    Record "Backend" "SKIPPED" "Up to date (no source changes; use -Force to rebuild)"
  } elseif (-not (Has-Command "go")) {
    Record "Backend" "SKIPPED" "'go' not installed locally - built automatically in .github/workflows/docker-ghcr.yml"
  } else {
    # Ensure application/statics/assets.zip exists with 'assets/build/*' prefix
    $zipPath = "$Root\application\statics\assets.zip"
    if (Test-Path "$Root\assets\build") {
      if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
      Push-Location $Root
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      [System.IO.Compression.ZipFile]::CreateFromDirectory("$Root\assets\build", "$env:TEMP\pd_assets_tmp.zip")
      # Re-pack with assets/build/ prefix if needed via tar or python/node, or zip directly with Compress-Archive on staged folder
      $stageDir = "$env:TEMP\pd_zip_stage"
      if (Test-Path $stageDir) { Remove-Item $stageDir -Recurse -Force }
      New-Item -ItemType Directory -Force -Path "$stageDir\assets" | Out-Null
      Copy-Item "$Root\assets\build" "$stageDir\assets\build" -Recurse
      [System.IO.Compression.ZipFile]::CreateFromDirectory($stageDir, $zipPath)
      Remove-Item $stageDir -Recurse -Force
      Remove-Item "$env:TEMP\pd_assets_tmp.zip" -Force -ErrorAction SilentlyContinue
      Pop-Location
    }
    $commit = (git -C $Root rev-parse --short HEAD 2>$null)
    if (-not $commit) { $commit = "000000" }
    $ldflags = "-s -w -X 'github.com/cloudreve/Cloudreve/v4/application/constants.BackendVersion=$($Config.Version)' -X 'github.com/cloudreve/Cloudreve/v4/application/constants.LastCommit=$commit'"
    Push-Location $Root
    go build -trimpath -ldflags $ldflags -o "$Root\pixeldrive.exe" .
    $goExit = $LASTEXITCODE
    Pop-Location
    if ($goExit -ne 0) {
      Record "Backend" "ERROR" "go build failed (exit code $goExit)"
    } else {
      Record "Backend" "OK" "Built pixeldrive.exe"
    }
  }
}

# ------------------------------------------------------------------------------
# 3. Docker Image (GHCR)
# ------------------------------------------------------------------------------
if ($runDocker) {
  Write-Section "3. Docker Image ($($Config.DockerImage):$($Config.Version))"
  $dockerStamp = "$Root\.build\.docker-build-stamp"
  $dockerSources = @("$Root\Dockerfile", "$Root\.dockerignore", "$Root\.build\entrypoint.sh", "$Root\.build\aria2.supervisor.conf", "$Root\main.go", "$Root\go.mod", "$Root\application", "$Root\cmd", "$Root\ent", "$Root\inventory", "$Root\middleware", "$Root\pkg", "$Root\routers", "$Root\service", "$Root\assets\src", "$Root\assets\public", "$Root\assets\package.json")
  if (-not (Has-Command "docker")) {
    Record "Docker" "SKIPPED" "'docker' not installed locally - use GitHub Actions: .github/workflows/docker-ghcr.yml"
  } elseif (-not (Needs-Build $dockerStamp $dockerSources) -and -not $Publish) {
    Record "Docker" "SKIPPED" "Up to date (no source changes; use -Force to rebuild)"
  } else {
    $commit = (git -C $Root rev-parse --short HEAD 2>$null)
    if (-not $commit) { $commit = "000000" }
    if (Needs-Build $dockerStamp $dockerSources) {
      docker build `
        --build-arg "VERSION=$($Config.Version)" `
        --build-arg "COMMIT=$commit" `
        -t "$($Config.DockerImage):$($Config.Version)" `
        -t "$($Config.DockerImage):latest" `
        $Root
      if ($LASTEXITCODE -ne 0) {
        Record "Docker" "ERROR" "docker build failed (exit code $LASTEXITCODE)"
        $dockerFailed = $true
      } else {
        New-Item -ItemType File -Path $dockerStamp -Force | Out-Null
        $dockerFailed = $false
      }
    } else {
      $dockerFailed = $false
    }
    if (-not $dockerFailed) {
      if ($Publish) {
        docker push "$($Config.DockerImage):$($Config.Version)"
        docker push "$($Config.DockerImage):latest"
        if ($LASTEXITCODE -ne 0) {
          Record "Docker" "ERROR" "docker push failed (exit code $LASTEXITCODE)"
        } else {
          Record "Docker" "OK" "Built and pushed $($Config.DockerImage):$($Config.Version) & :latest"
        }
      } else {
        Record "Docker" "OK" "Built locally (pass -Publish to push to $($Config.DockerRegistry))"
      }
    }
  }
}

# ------------------------------------------------------------------------------
# 4. Windows Desktop App (NSIS + Microsoft Store AppX/MSIX)
# ------------------------------------------------------------------------------
if ($runWindows) {
  Write-Section "4. Windows Desktop (NSIS + AppX/MSIX)"
  $winArtifact = "$Root\desktop\release\$($Config.AppName) $($Config.Version).appx"
  $winSources = @("$Root\desktop\src", "$Root\desktop\package.json", "$Root\desktop\build-resources", "$Root\assets\build\index.html")
  if (-not (Needs-Build $winArtifact $winSources)) {
    Record "Windows" "SKIPPED" "Up to date (no source changes; use -Force to rebuild)"
  } elseif (-not (Has-Command "npm.cmd")) {
    Record "Windows" "SKIPPED" "npm.cmd not found on PATH"
  } else {
    if (-not $SkipInstall -and -not (Test-Path "$Root\desktop\node_modules")) {
      npm.cmd --prefix "$Root\desktop" install --ignore-scripts
    }
    npm.cmd --prefix "$Root\desktop" run dist:win:all
    if ($LASTEXITCODE -ne 0) {
      Record "Windows" "ERROR" "electron-builder failed (exit code $LASTEXITCODE)"
    } else {
      Record "Windows" "OK" "Packaged NSIS & AppX/MSIX in desktop/release/"
    }
  }
}

# ------------------------------------------------------------------------------
# 5. Android App (Google Play AAB)
# ------------------------------------------------------------------------------
if ($runAndroid) {
  Write-Section "5. Android Play Store (AAB)"
  $aabArtifact = "$Root\android-app\android\app\build\outputs\bundle\release\app-release.aab"
  $androidSources = @(
    "$Root\android-app\capacitor.config.ts",
    "$Root\android-app\package.json",
    "$Root\android-app\resources",
    "$Root\android-app\android\app\build.gradle",
    "$Root\android-app\android\variables.gradle",
    "$Root\android-app\android\app\proguard-rules.pro",
    "$Root\android-app\android\gradle.properties",
    "$Root\assets\build\index.html"
  )
  if (-not (Needs-Build $aabArtifact $androidSources)) {
    Record "Android" "SKIPPED" "Up to date (no source changes; use -Force to rebuild)"
  } elseif (-not (Has-Command "npm.cmd")) {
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
      # Auto-select JDK 17/21 if JAVA_HOME points to a JRE (missing javac) or incompatible JDK
      $jdkCandidate = Get-ChildItem -Path "C:\Program Files\Eclipse Adoptium\jdk-21*","C:\Program Files\Eclipse Adoptium\jdk-17*","C:\Program Files\Android\Android Studio\jbr" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
      if ($jdkCandidate) {
        $env:JAVA_HOME = $jdkCandidate
        Write-Host "Using JAVA_HOME=$jdkCandidate" -ForegroundColor DarkGray
      }

      # Load local signing config if present (gitignored, never committed)
      $localSigning = "$Root\scripts\android-signing.local.ps1"
      if (Test-Path $localSigning) {
        Write-Host "Loading local signing config from scripts/android-signing.local.ps1" -ForegroundColor DarkGray
        . $localSigning
      }

      # Validate keystore availability if signing is configured
      $willSign = $false
      if ($env:PIXELDRIVE_KEYSTORE_PATH -and (Test-Path $env:PIXELDRIVE_KEYSTORE_PATH)) {
        $willSign = $true
        $keytool = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME "bin\keytool.exe" } else { "keytool" }
        if (Test-Path $keytool) {
          Write-Host "Signing keystore SHA-256 fingerprint:" -ForegroundColor DarkGray
          & $keytool -list -v -keystore $env:PIXELDRIVE_KEYSTORE_PATH -alias $env:PIXELDRIVE_KEYSTORE_ALIAS -storepass $env:PIXELDRIVE_KEYSTORE_PASSWORD 2>$null | Select-String "SHA256:"
        }
      } elseif ($env:PIXELDRIVE_KEYSTORE_PATH) {
        Write-Warning "PIXELDRIVE_KEYSTORE_PATH set to '$env:PIXELDRIVE_KEYSTORE_PATH' but file not found. Building unsigned AAB."
      } else {
        Write-Warning "No signing config found (scripts/android-signing.local.ps1 or PIXELDRIVE_KEYSTORE_* env vars). Building unsigned AAB."
      }

      & "$Root\android-app\android\gradlew.bat" -p "$Root\android-app\android" bundleRelease
      if ($LASTEXITCODE -ne 0) {
        Record "Android" "ERROR" "Gradle bundleRelease failed (exit code $LASTEXITCODE). Ensure JDK 17 or 21 is installed and Android SDK licenses are accepted."
      } elseif ($willSign) {
        # Verify AAB signature using jarsigner
        $jarsigner = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME "bin\jarsigner.exe" } else { "jarsigner" }
        $verifyOut = & $jarsigner -verify -verbose -certs $aabArtifact 2>&1
        if ($LASTEXITCODE -eq 0 -and ($verifyOut | Select-String "jar verified")) {
          Record "Android" "OK" "Signed & verified AAB ready at $aabArtifact"
        } else {
          Record "Android" "ERROR" "AAB built but signature verification failed! Check keystore config."
        }
      } else {
        Record "Android" "OK" "Unsigned AAB ready at $aabArtifact (copy scripts/android-signing.local.example.ps1 -> scripts/android-signing.local.ps1 to sign)"
      }
    } else {
      Record "Android" "SKIPPED" "Synced Capacitor project; Gradle wrapper missing"
    }
    Pop-Location
  }
}

# ------------------------------------------------------------------------------
# 6. Apple Placeholders (macOS MAS & iOS - BUILD ONLY, NO PUBLISH)
# ------------------------------------------------------------------------------
if ($runApple) {
  Write-Section "6. Apple Placeholders (macOS MAS & iOS - Publish Disabled)"
  if (-not $IsMacOS) {
    Record "Apple (macOS/iOS)" "SKIPPED" "Placeholder ready - requires macOS/Xcode or GitHub Actions (store-release.yml with include_apple=true). Publishing is disabled."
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

Write-Section "Built Artifacts"
$Artifacts = @(
  @{ Name = "Web UI (SPA + PWA)";           Path = "$Root\assets\build\index.html" },
  @{ Name = "Embedded Statics Zip";         Path = "$Root\application\statics\assets.zip" },
  @{ Name = "Go Backend Binary";            Path = "$Root\pixeldrive.exe" },
  @{ Name = "Windows Store AppX/MSIX";      Path = "$Root\desktop\release\$($Config.AppName) $($Config.Version).appx" },
  @{ Name = "Windows Installer (NSIS)";     Path = "$Root\desktop\release\$($Config.AppName) Setup $($Config.Version).exe" },
  @{ Name = "Android Play Store AAB";       Path = "$Root\android-app\android\app\build\outputs\bundle\release\app-release.aab" },
  @{ Name = "Android ProGuard Mapping";     Path = "$Root\android-app\android\app\build\outputs\mapping\release\mapping.txt" }
)
foreach ($a in $Artifacts) {
  if (Test-Path $a.Path) {
    $fi = Get-Item $a.Path
    $sizeMB = [Math]::Round($fi.Length / 1MB, 2)
    $stamp = $fi.LastWriteTime.ToString("yyyy-MM-dd HH:mm")
    Write-Host ("  [FOUND] {0,-26} {1,8:N2} MB  ({2})  {3}" -f $a.Name, $sizeMB, $stamp, $a.Path) -ForegroundColor Green
  } else {
    Write-Host ("  [MISS ] {0,-26} {1}" -f $a.Name, $a.Path) -ForegroundColor DarkGray
  }
}
if (Has-Command "docker") {
  $prevEAP = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  try {
    $img = docker images -q "$($Config.DockerImage):$($Config.Version)" 2>$null
    if ($img) {
      Write-Host ("  [FOUND] {0,-26} image id {1}  {2}:{3}" -f "Docker Image", $img, $Config.DockerImage, $Config.Version) -ForegroundColor Green
    }
  } finally {
    $ErrorActionPreference = $prevEAP
  }
}
Write-Host ""
