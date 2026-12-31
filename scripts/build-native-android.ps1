# Builds & signs the Native Android Jetpack Compose AAB (android-native/)
# Owner: PixelDrive, Anantachitta
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

$signingFile = Join-Path $PSScriptRoot "android-signing.local.ps1"
if (Test-Path $signingFile) {
  . $signingFile
  Write-Host "[OK] Loaded local Android signing config" -ForegroundColor Green
} else {
  Write-Host "[WARN] scripts/android-signing.local.ps1 not found - building unsigned AAB" -ForegroundColor Yellow
}

$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot"
$env:ANDROID_HOME = "C:\Users\vkart\Softwares\Android SDK"
$env:ANDROID_SDK_ROOT = "C:\Users\vkart\Softwares\Android SDK"

Push-Location (Join-Path $Root "android-native")
try {
  .\gradlew.bat bundleRelease --no-daemon
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
  $aab = "app\build\outputs\bundle\release\app-release.aab"
  if (Test-Path $aab) {
    Write-Host "`nVerifying AAB signature..." -ForegroundColor Cyan
    & "$env:JAVA_HOME\bin\jarsigner.exe" -verify -strict $aab
    $hash = (Get-FileHash $aab -Algorithm SHA256).Hash
    $sizeMb = [math]::Round((Get-Item $aab).Length / 1MB, 2)
    Write-Host "[OK] Native Android AAB: $sizeMb MB | SHA256: $hash" -ForegroundColor Green
  }
} finally {
  Pop-Location
}
