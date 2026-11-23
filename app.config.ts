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
    serverUrl:
      process.env.FLOW_SERVER_URL ??
      process.env.HEALTH_OS_SERVER_URL ??
      "http://localhost:8000/api",
    serverApiKey:
      process.env.FLOW_API_KEY ??
      process.env.HEALTH_OS_API_KEY ??
      "",
    eas: {
      projectId: "824c3b7e-6700-4f5d-8961-280b98eb9e74",
    },
  },
});
