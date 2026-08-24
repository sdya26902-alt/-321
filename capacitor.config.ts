import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.maw3idi.app",
  appName: "موعدي",
  webDir: "dist",
  server: {
    androidScheme: "https",
    // In production, load from the deployed URL. During development,
    // comment this out and use `npx cap sync` with a local build.
    url: "https://maw3idi.com",
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 2000,
      backgroundColor: "#0B4F4A",
      showSpinner: true,
      spinnerColor: "#E1A940",
      androidScaleType: "CENTER_CROP",
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#0B4F4A",
      overlaysWebView: false,
    },
  },
  android: {
    allowMixedContent: false,
    buildOptions: {
      keystorePath: undefined,
      keystorePassword: undefined,
      keystoreAlias: undefined,
      keystoreAliasPassword: undefined,
      releaseType: "APK",
    },
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#0B4F4A",
  },
};

export default config;
