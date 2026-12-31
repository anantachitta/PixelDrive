<#
.SYNOPSIS
  Unified build, sign, verify, and publish release script for PixelDrive.
  Owner: PixelDrive, Anantachitta

.EXAMPLES
  .\scripts\release.ps1 -Target docker -Version 4.52.0 -Sign -Verify -Publish
  .\scripts\release.ps1 -Target all -Version 4.52.0 -Sign -Verify
  .\scripts\release.ps1 -Target android-native -Version 4.52.0 -Sign -Verify
  .\scripts\release.ps1 -Target windows -Version 4.52.0 -Verify
#>

param(
  [ValidateSet("all", "web", "backend", "docker", "windows", "android", "android-native", "apple")]
  [string]$Target = "all",
  [string]$Version = "4.52.0",
  [switch]$Build,
  [switch]$Sign,
  [switch]$Verify,
  [switch]$Publish,
  [switch]$Force
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$DockerRepo = "ghcr.io/anantachitta/pixeldrive"
$ExpectedAndroidPkg = "com.anantachitta.pixeldrive"
$ExpectedJavaHome = "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot"
if (-not $env:JAVA_HOME -and (Test-Path $ExpectedJavaHome)) {
  $env:JAVA_HOME = $ExpectedJavaHome
}

$Results = [System.Collections.Generic.List[object]]::new()
$Failed = $false

function Write-Section([string]$Title) {
  Write-Host "`n============================================================" -ForegroundColor Cyan
  Write-Host "  $Title" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor Cyan
}

function Add-Check([string]$Name, [string]$Status, [string]$Detail) {
  $Results.Add([PSCustomObject]@{ Check = $Name; Status = $Status; Detail = $Detail })
  $color = switch ($Status) {
    "PASS" { "Green" }
    "WARN" { "Yellow" }
    "SKIP" { "DarkYellow" }
    default { "Red" }
  }
  Write-Host "  [$Status] $Name - $Detail" -ForegroundColor $color
  if ($Status -eq "FAIL") {
    $script:Failed = $true
  }
}

function Load-SigningEnv {
  $localSigning = Join-Path $PSScriptRoot "android-signing.local.ps1"
  if (Test-Path $localSigning) {
    . $localSigning
    Write-Host "[OK] Loaded local signing config: scripts/android-signing.local.ps1" -ForegroundColor Green
  } else {
    Write-Host "[WARN] scripts/android-signing.local.ps1 not found (relying on existing env vars)" -ForegroundColor Yellow
  }
}

function Verify-FileArtifact([string]$Label, [string]$RelPath, [double]$MinSizeMB = 0.001) {
  $full = Join-Path $Root $RelPath
  if (-not (Test-Path $full)) {
    Add-Check $Label "FAIL" "Missing: $RelPath"
    return $null
  }
  $item = Get-Item $full
  $sizeMb = [math]::Round($item.Length / 1MB, 2)
  $minBytes = [long]($MinSizeMB * 1MB)
  if ($item.Length -lt $minBytes -or $item.Length -eq 0) {
    Add-Check $Label "FAIL" "Too small ($($item.Length) bytes < $minBytes bytes): $RelPath"
    return $null
  }
  $hash = (Get-FileHash $full -Algorithm SHA256).Hash
  $sizeLabel = if ($sizeMb -gt 0) { "$sizeMb MB" } else { "$([math]::Round($item.Length / 1KB, 1)) KB" }
  Add-Check $Label "PASS" "$sizeLabel | SHA256: $($hash.Substring(0, 16))... | $($item.LastWriteTime.ToString('yyyy-MM-dd HH:mm'))"
  return [PSCustomObject]@{
    artifact = $Label
    path     = $RelPath
    sizeMB   = $sizeMb
    sha256   = $hash
  }
}

function Verify-AndroidAab([string]$Label, [string]$RelPath, [string]$ManifestRelPath) {
  $meta = Verify-FileArtifact $Label $RelPath 0.5
  if (-not $meta) { return }
  $full = Join-Path $Root $RelPath

  # Check package name in merged manifest if available
  $manifestFull = Join-Path $Root $ManifestRelPath
  if (Test-Path $manifestFull) {
    $pkgMatch = Select-String -Path $manifestFull -Pattern 'package="([^"]+)"' | Select-Object -First 1
    if ($pkgMatch) {
      $pkg = $pkgMatch.Matches[0].Groups[1].Value
      if ($pkg -eq $ExpectedAndroidPkg) {
        Add-Check "$Label (Package)" "PASS" $pkg
      } else {
        Add-Check "$Label (Package)" "FAIL" "Expected $ExpectedAndroidPkg, got $pkg"
      }
    }
  }

  # Check signing certificate via keytool
  $keytool = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME "bin\keytool.exe" } else { "keytool" }
  if (Get-Command $keytool -ErrorAction SilentlyContinue) {
    $certOut = & $keytool -printcert -jarfile $full 2>&1 | Out-String
    if ($certOut -match 'SHA1:\s*([0-9A-F:]+)') {
      Add-Check "$Label (Signature)" "PASS" "Signed | SHA1: $($Matches[1])"
    } else {
      Add-Check "$Label (Signature)" "FAIL" "No valid JAR signing certificate found"
    }
  } else {
    Add-Check "$Label (Signature)" "WARN" "keytool not found; skipped cert inspection"
  }

  # Check embedded R8 deobfuscation mapping
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [System.IO.Compression.ZipFile]::OpenRead($full)
  try {
    $mapEntry = $zip.Entries | Where-Object { $_.FullName -eq "BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map" } | Select-Object -First 1
    if ($mapEntry -and $mapEntry.Length -gt 0) {
      Add-Check "$Label (R8 Map)" "PASS" "$([math]::Round($mapEntry.Length / 1MB, 2)) MB embedded"
    } else {
      Add-Check "$Label (R8 Map)" "WARN" "No embedded proguard.map inside AAB"
    }
  } finally {
    $zip.Dispose()
  }
}

$doAll           = $Target -eq "all"
$doWeb           = $doAll -or $Target -eq "web"
$doBackend       = $doAll -or $Target -eq "backend"
$doDocker        = $doAll -or $Target -eq "docker"
$doWindows       = $doAll -or $Target -eq "windows"
$doAndroid       = $doAll -or $Target -eq "android"
$doAndroidNative = $doAll -or $Target -eq "android-native"
$doApple         = $Target -eq "apple"

# Default: if none of Build/Verify/Publish specified, run Verify
if (-not $Build -and -not $Verify -and -not $Publish) {
  $Verify = $true
}

Write-Host "PixelDrive Release Pipeline | v$Version | Target=$Target | Owner: PixelDrive, Anantachitta" -ForegroundColor Magenta

if ($Sign) {
  Load-SigningEnv
}

# ------------------------------------------------------------------------------
# 1. Optional Build Phase
# ------------------------------------------------------------------------------
if ($Build) {
  Write-Section "Build Phase"
  $buildScript = Join-Path $PSScriptRoot "build-all.ps1"
  $forceFlag = if ($Force) { @("-Force") } else { @() }
  switch ($Target) {
    "all" {
      powershell -ExecutionPolicy Bypass -File $buildScript -Target All -SkipInstall @forceFlag
      if ($LASTEXITCODE -ne 0) { $Failed = $true }
      powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "build-native-android.ps1")
      if ($LASTEXITCODE -ne 0) { $Failed = $true }
    }
    "web"            { powershell -ExecutionPolicy Bypass -File $buildScript -Target Web -SkipInstall @forceFlag }
    "backend"        { powershell -ExecutionPolicy Bypass -File $buildScript -Target Backend -SkipInstall @forceFlag }
    "docker"         { powershell -ExecutionPolicy Bypass -File $buildScript -Target Docker -SkipInstall @forceFlag }
    "windows"        { powershell -ExecutionPolicy Bypass -File $buildScript -Target Windows -SkipInstall @forceFlag }
    "android"        { powershell -ExecutionPolicy Bypass -File $buildScript -Target Android -SkipInstall @forceFlag }
    "android-native" { powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "build-native-android.ps1") }
    "apple"          { Add-Check "Apple Build" "SKIP" "Placeholder only; run on macOS with Xcode" }
  }
  if ($LASTEXITCODE -ne 0 -and $Target -ne "apple") {
    Add-Check "Build ($Target)" "FAIL" "Exit code $LASTEXITCODE"
  }
}

# ------------------------------------------------------------------------------
# 2. Verification Phase
# ------------------------------------------------------------------------------
if ($Verify) {
  Write-Section "Artifact Verification (v$Version)"

  if ($doWeb) {
    Verify-FileArtifact "Web UI (index.html)" "assets\build\index.html" 0.001 | Out-Null
    Verify-FileArtifact "Web Service Worker" "assets\build\sw.js" 0.001 | Out-Null
  }

  if ($doBackend) {
    Verify-FileArtifact "Embedded Statics Zip" "application\statics\assets.zip" 1.0 | Out-Null
    Verify-FileArtifact "Go Backend Binary" "pixeldrive.exe" 10.0 | Out-Null
  }

  if ($doWindows) {
    Verify-FileArtifact "Windows Store AppX/MSIX" "desktop\release\PixelDrive $Version.appx" 20.0 | Out-Null
    $nsis = Verify-FileArtifact "Windows Installer (NSIS)" "desktop\release\PixelDrive Setup $Version.exe" 20.0
    if ($nsis) {
      $sig = Get-AuthenticodeSignature (Join-Path $Root "desktop\release\PixelDrive Setup $Version.exe")
      if ($sig.Status -eq "Valid") {
        Add-Check "Windows NSIS (Signature)" "PASS" "Valid Authenticode signature"
      } else {
        Add-Check "Windows NSIS (Signature)" "WARN" "Status=$($sig.Status) (optional for Store AppX; Partner Center signs MSIX)"
      }
    }
  }

  if ($doAndroidNative) {
    Verify-AndroidAab "Native Android Compose AAB" `
      "android-native\app\build\outputs\bundle\release\app-release.aab" `
      "android-native\app\build\intermediates\merged_manifest\release\processReleaseMainManifest\AndroidManifest.xml"
  }

  if ($doAndroid) {
    Verify-AndroidAab "Capacitor Android AAB" `
      "android-app\android\app\build\outputs\bundle\release\app-release.aab" `
      "android-app\android\app\build\intermediates\merged_manifest\release\processReleaseMainManifest\AndroidManifest.xml"
  }

  if ($doDocker) {
    $imgTag = "${DockerRepo}:${Version}"
    $inspectId = docker image inspect $imgTag --format '{{.Id}}' 2>$null
    if ($LASTEXITCODE -eq 0 -and $inspectId) {
      $shortId = $inspectId.Replace("sha256:", "").Substring(0, 12)
      Add-Check "Docker Image ($imgTag)" "PASS" "Local image id $shortId"
      # Tag :latest alongside :<Version>
      docker tag $imgTag "${DockerRepo}:latest"
      if ($LASTEXITCODE -eq 0) {
        Add-Check "Docker Tag (${DockerRepo}:latest)" "PASS" "Tagged to $shortId"
      } else {
        Add-Check "Docker Tag (${DockerRepo}:latest)" "FAIL" "Failed to tag :latest"
      }
    } else {
      Add-Check "Docker Image ($imgTag)" "FAIL" "Image not found locally. Re-run with -Build."
    }
  }

  if ($doApple) {
    Verify-FileArtifact "iOS Info.plist" "ios-native\PixelDrive\Info.plist" 0.0001 | Out-Null
    Add-Check "Apple Publishing" "SKIP" "Disabled until macOS/Xcode pipeline is activated"
  }
}

# ------------------------------------------------------------------------------
# 3. Publish Phase
# ------------------------------------------------------------------------------
if ($Publish) {
  Write-Section "Publish Phase"
  if ($doDocker) {
    $imgTag = "${DockerRepo}:${Version}"
    $latestTag = "${DockerRepo}:latest"

    Write-Host "Pushing $imgTag ..." -ForegroundColor Cyan
    docker push $imgTag
    if ($LASTEXITCODE -ne 0) {
      Add-Check "Docker Push ($imgTag)" "FAIL" "Push failed (ensure 'docker login ghcr.io' with write:packages scope)"
    } else {
      Add-Check "Docker Push ($imgTag)" "PASS" "Published to GHCR"
    }

    Write-Host "Pushing $latestTag ..." -ForegroundColor Cyan
    docker push $latestTag
    if ($LASTEXITCODE -ne 0) {
      Add-Check "Docker Push ($latestTag)" "FAIL" "Push failed"
    } else {
      Add-Check "Docker Push ($latestTag)" "PASS" "Published to GHCR"
    }
  } else {
    Add-Check "Publish ($Target)" "SKIP" "Automated CLI publish is currently wired for -Target docker (GHCR)"
  }
}

# ------------------------------------------------------------------------------
# Summary
# ------------------------------------------------------------------------------
Write-Section "Release Summary (v$Version)"
$Results | Format-Table -AutoSize
if ($Failed) {
  Write-Host "[ERROR] One or more release checks failed." -ForegroundColor Red
  exit 1
}
Write-Host "[OK] Release pipeline completed cleanly." -ForegroundColor Green
exit 0
