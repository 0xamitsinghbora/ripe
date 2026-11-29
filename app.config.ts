import type { ExpoConfig } from "expo/config";

export default (): ExpoConfig => ({
  name: "Ripe",
  slug: "flow",
  version: "1.2.1",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "flow",
  userInterfaceStyle: "automatic",
  newArchEnabled: true,
  ios: {
    bundleIdentifier: "com.flow.app",
    supportsTablet: false,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: "com.flow.app",
    adaptiveIcon: {
      foregroundImage: "./assets/images/adaptive-icon.png",
      monochromeImage: "./assets/images/adaptive-icon-monochrome.png",
      backgroundColor: "#0E0E10",
    },
    edgeToEdgeEnabled: true,
  },
  plugins: [
    "expo-secure-store",
    "expo-router",
    "expo-localization",
    "expo-asset",
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 96,
        backgroundColor: "#F4F4F2",
        dark: {
          image: "./assets/images/splash-icon-dark.png",
          backgroundColor: "#000000",
        },
      },
    ],
    [
      "expo-camera",
      {
        cameraPermission:
          "Ripe uses the camera to let you take photos of your meals so the AI can calculate calories and macros.",
        recordAudioAndroid: false,
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission:
          "Ripe needs access to your photos to let you import food images for calorie analysis.",
      },
    ],
  ],

  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    // The Ripe API (server/). No secret ships in the app: each install signs
    // in as its own guest account.
    apiUrl: process.env.RIPE_API_URL ?? "http://localhost:8000",
    // Product analytics and session replay. The project token is public by
    // design (it can only send events). Unset = analytics off.
    posthogKey: process.env.POSTHOG_PROJECT_TOKEN,
    posthogHost: process.env.POSTHOG_HOST ?? "https://us.i.posthog.com",
    // RevenueCat's public Google Play SDK key (goog_...). Public by design:
    // it can only start purchases, the server decides who is Pro. Unset =
    // no paywall (everyone stays on the free allowance).
    revenueCatAndroidKey: process.env.REVENUECAT_ANDROID_API_KEY,
    eas: {
      projectId: "824c3b7e-6700-4f5d-8961-280b98eb9e74",
    },
  },
});
