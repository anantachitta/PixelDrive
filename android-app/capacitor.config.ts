import type { CapacitorConfig } from "@capacitor/cli";

const isDev = process.env.CAPACITOR_DEV === "true";

const config: CapacitorConfig = {
  appId: "com.anantachitta.pixeldrive",
  appName: "PixelDrive",
  // Uses the zero-hardcoded-URL launcher screen (works for both Android & iOS).
  // Users enter their own PixelDrive server URL on first launch; it is verified
  // via /api/v4/site/ping and saved locally in localStorage.
  webDir: "launcher",
  server: {
    androidScheme: "https",
    cleartext: isDev,
  },
  android: {
    allowMixedContent: isDev,
    backgroundColor: "#111418",
    buildOptions: {
      keystorePath: process.env.PIXELDRIVE_KEYSTORE_PATH || undefined,
      keystorePassword: process.env.PIXELDRIVE_KEYSTORE_PASSWORD || undefined,
      keystoreAlias: process.env.PIXELDRIVE_KEYSTORE_ALIAS || undefined,
      keystoreAliasPassword: process.env.PIXELDRIVE_KEYSTORE_ALIAS_PASSWORD || undefined,
      releaseType: "AAB",
      signingType: "apksigner",
    },
  },
  ios: {
    scheme: "PixelDrive",
    contentInset: "automatic",
    backgroundColor: "#111418",
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 1000,
      backgroundColor: "#111418",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#111418",
      overlaysWebView: false,
    },
  },
};

export default config;
