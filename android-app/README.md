# PixelDrive Android App (Capacitor)

Wraps the redesigned `assets/` React UI for Android with mobile-first bottom navigation, safe-area inset handling, and native Capacitor bridges.

## Setup & Build

1. Build the shared web bundle:
   ```bash
   cd ../assets
   npm install
   npm run build-prod
   ```

2. Initialize & sync the Android project:
   ```bash
   cd ../android-app
   npm install
   npm run init:android
   npm run sync
   ```

3. Open in Android Studio or build APK:
   ```bash
   npm run open
   # or: cd android && ./gradlew assembleDebug
   ```
