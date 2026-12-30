# Apple App Store Publishing Guide (macOS & iOS)

> **Status:** Scaffolding ready — dormant by default until Apple device development begins.

## 1. Prerequisites
- **Apple Developer Program** membership.
- Reserve Bundle IDs in **App Store Connect**:
  - macOS Desktop: `com.pixeldrive.desktop` (`desktop/package.json`)
  - iOS Mobile: `com.pixeldrive.app` (`android-app/capacitor.config.ts`)

---

## 2. macOS App Store (`mas`)
1. Download your **Mac App Distribution** provisioning profile and place it at:
   `desktop/build-resources/embedded.provisionprofile`
2. App Sandbox entitlements are pre-configured in:
   - [desktop/build-resources/entitlements.mas.plist](desktop/build-resources/entitlements.mas.plist)
   - [desktop/build-resources/entitlements.mas.inherit.plist](desktop/build-resources/entitlements.mas.inherit.plist)
3. Build on macOS:
   ```bash
   cd desktop
   npm install
   npm run dist:mac:store
   ```
4. Upload the generated `.pkg` in `desktop/release/mas*/` via **Transporter** or `xcrun altool` / `xcrun notarytool`.

---

## 3. iOS App Store (Capacitor)
1. Initialize & sync on macOS with Xcode installed:
   ```bash
   cd android-app
   npm install
   npm run init:ios
   npx capacitor-assets generate --ios --assetPath resources
   npm run build:ios
   npm run open:ios
   ```
2. In Xcode:
   - Select team & signing profile for `com.pixeldrive.app`.
   - Set **Product → Archive** → **Distribute App → App Store Connect**.

---

## 4. Activating in GitHub Actions CI/CD
In [.github/workflows/store-release.yml](.github/workflows/store-release.yml):
- Add secrets `APPLE_MAS_CERT_P12` and `APPLE_MAS_CERT_PASSWORD`.
- Trigger **Run workflow** with `include_apple = true` (or remove the `if:` guard when ready to build Apple targets on every `v*` tag).
