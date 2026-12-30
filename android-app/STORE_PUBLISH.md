# Google Play Store Publishing Guide

## 1. Generate Upload Keystore (One-Time)
```bash
keytool -genkey -v -keystore android-app/upload-keystore.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias pixeldrive-upload
```
On Windows PowerShell (with Eclipse Adoptium JRE):
```powershell
& "C:\Program Files\Eclipse Adoptium\jre-21.0.13.10002-hotspot\bin\keytool.exe" `
  -genkey -v `
  -keystore "android-app\upload-keystore.jks" `
  -keyalg RSA -keysize 2048 -validity 10000 `
  -alias pixeldrive-upload
```
Keep `upload-keystore.jks` out of Git (add to `.gitignore`) and store its Base64 + passwords in GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEYSTORE_ALIAS`, `ANDROID_KEYSTORE_ALIAS_PASSWORD`).

## 2. Get the SHA-256 Certificate Fingerprint
```powershell
& "C:\Program Files\Eclipse Adoptium\jre-21.0.13.10002-hotspot\bin\keytool.exe" `
  -list -v `
  -keystore "android-app\upload-keystore.jks" `
  -alias pixeldrive-upload | Select-String "SHA256"
```
Copy the `XX:XX:XX:...` value after `SHA256:` and paste it into the **SHA-256 certificate fingerprint** field when registering `com.anantachitta.pixeldrive`.

> **Note:** If you use **Google Play App Signing** and configure **Play App Links / OAuth**, also add the **App signing key certificate SHA-256** from **Google Play Console → Setup → App integrity → App signing** after uploading your first `.aab`.

## 3. Configure Local Signing & Verification (Gitignored)
1. Copy the template to your local gitignored config file:
   ```powershell
   Copy-Item "scripts\android-signing.local.example.ps1" "scripts\android-signing.local.ps1"
   ```
2. Edit `scripts\android-signing.local.ps1` with your keystore path, alias, and passwords (both `*.jks`/`*.keystore` and `scripts/android-signing.local.ps1` are in `.gitignore` and must never be committed).
3. `android-app/android/app/build.gradle` reads `PIXELDRIVE_KEYSTORE_PATH`, `PIXELDRIVE_KEYSTORE_PASSWORD`, `PIXELDRIVE_KEYSTORE_ALIAS`, and `PIXELDRIVE_KEYSTORE_ALIAS_PASSWORD` automatically during `bundleRelease`.

## 4. Build & Verify the Signed Play Store App Bundle (`.aab`)
```powershell
# From repository root (auto-selects JDK 17/21, loads local signing config, prints SHA-256, builds, and verifies with jarsigner):
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-all.ps1 -Target Android -SkipInstall -Force
```
Or verify any `.aab` manually:
```powershell
& "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.1+2-hotspot\bin\jarsigner.exe" `
  -verify -verbose -certs "android-app\android\app\build\outputs\bundle\release\app-release.aab" | Select-Object -Last 5
```
*(Look for `jar verified.`.)*

Or inside `android-app/`:
```bash
npm install
npm run init:android        # first time only
npm run assets:generate     # generates adaptive launcher & splash from resources/icon.png
npm run bundle:playstore    # builds assets/build, syncs Capacitor, runs ./gradlew bundleRelease
```
Output AAB: `android-app/android/app/build/outputs/bundle/release/app-release.aab`.

## 5. Google Play Console Checklist
- **App ID:** `com.anantachitta.pixeldrive` (configured in `android-app/capacitor.config.ts`).
- **Target SDK:** Ensure `targetSdkVersion` is `35` (Android 15) in `android/variables.gradle` to meet Google Play requirements.
- **Play App Signing:** Opt into Google Play App Signing and upload `app-release.aab` to the **Internal testing** track first.
- **Store Listing:** Metadata template is in `android-app/playstore/metadata.json`.
- **Data Safety & Privacy Policy:** Declare account login, file uploads, and optional network/storage permissions, and link a public Privacy Policy URL.
