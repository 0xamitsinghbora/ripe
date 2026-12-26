import type { ExpoConfig } from "expo/config";

// The EAS project (expo.dev) this app builds and publishes OTA updates under.
// Used for extra.eas.projectId and as the fallback updates URL when
// EXPO_UPDATES_URL is unset during self-hosted OTA rollout.
const easProjectId = "b6b14f63-060b-4646-bede-852677999973"; // @0xamitsinghbora/ripe
const customUpdatesUrl = process.env.EXPO_UPDATES_URL?.trim();
const customUpdatesChannel = process.env.EXPO_UPDATES_CHANNEL?.trim();
const customUpdatesCertPath = process.env.EXPO_UPDATES_CERT_PATH?.trim();
const customUpdatesKeyId = process.env.EXPO_UPDATES_KEY_ID?.trim() || "main";

export default (): ExpoConfig => ({
  name: "Ripe",
  slug: "ripe",
  version: "1.2.1",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "ripe",
  userInterfaceStyle: "automatic",
  newArchEnabled: true,
  // OTA updates (expo-updates). An update only reaches builds whose native
  // code matches it: the fingerprint changes whenever a native dependency,
  // config plugin or native setting changes, so JS that needs new native
  // code can't be pushed to an old binary.
  runtimeVersion: process.env.EXPO_DEV_RUNTIME ?? { policy: "fingerprint" },
  updates: {
    url: customUpdatesUrl || `https://u.expo.dev/${easProjectId}`,
    // Check at each cold start, but don't hold the splash screen for it: a
    // downloaded update is applied on the following launch.
    checkAutomatically: "ON_LOAD",
    fallbackToCacheTimeout: 0,
    ...(customUpdatesChannel
      ? { requestHeaders: { "expo-channel-name": customUpdatesChannel } }
      : {}),
    ...(customUpdatesCertPath
      ? {
          codeSigningCertificate: customUpdatesCertPath,
          codeSigningMetadata: {
            keyid: customUpdatesKeyId,
            alg: "rsa-v1_5-sha256",
          },
        }
      : {}),
  },
  ios: {
    bundleIdentifier: "com.ripe.app",
    supportsTablet: false,
    usesAppleSignIn: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      ...(process.env.RIPE_E2E === "1"
        ? {
            NSAppTransportSecurity: {
              NSAllowsLocalNetworking: true,
              NSExceptionDomains: {
                "10.0.2.2": {
                  NSExceptionAllowsInsecureHTTPLoads: true,
                },
              },
            },
          }
        : {}),
    },
  },
  android: {
    package: "com.ripe.app",
    adaptiveIcon: {
      foregroundImage: "./assets/images/adaptive-icon.png",
      monochromeImage: "./assets/images/adaptive-icon-monochrome.png",
      backgroundColor: "#0E0E10",
    },
    // Health Connect data types read and written (lib/health/healthConnect.ts).
    // Each must also be declared in the Play Console's health apps form.
    permissions: [
      "android.permission.health.READ_STEPS",
      "android.permission.health.READ_SLEEP",
      "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
      "android.permission.health.READ_EXERCISE",
      "android.permission.health.READ_WEIGHT",
      "android.permission.health.WRITE_NUTRITION",
    ],
  },
  plugins: [
    "./plugins/withAndroidShareTarget",
    "./plugins/withIosShareTarget",
    "expo-router",
    "expo-localization",
    "expo-asset",
    "expo-updates",
    "expo-apple-authentication",
    "expo-secure-store",
    "expo-web-browser",
    [
      "expo-notifications",
      {
        icon: "./assets/images/adaptive-icon-monochrome.png",
        color: "#0E0E10",
      },
    ],
    // Health Connect needs Android 8+ (API 26) and compiles against SDK 36.
    "react-native-health-connect",
    [
      "expo-build-properties",
      {
        android: {
          minSdkVersion: 26,
          compileSdkVersion: 36,
          targetSdkVersion: 36,
          usesCleartextTraffic: true,
        },
        ios: {
          deploymentTarget: "17.0",
        },
      },
    ],
    [
      // Home-screen widget (lib/widgets). Rendered by the JS task registered in index.ts.
      "react-native-android-widget",
      {
        widgets: [
          {
            name: "CaloriesLeft",
            label: "Calories left",
            description: "Calories left today and your macros",
            minWidth: "180dp",
            minHeight: "110dp",
            targetCellWidth: 3,
            targetCellHeight: 2,
            resizeMode: "horizontal|vertical",
            // The app also redraws it whenever a meal is logged.
            updatePeriodMillis: 30 * 60 * 1000,
          },
          {
            name: "Water",
            label: "Water",
            description: "Water today, and a glass more in one tap",
            minWidth: "110dp",
            minHeight: "110dp",
            targetCellWidth: 2,
            targetCellHeight: 2,
            resizeMode: "horizontal|vertical",
            updatePeriodMillis: 30 * 60 * 1000,
          },
          {
            name: "UsualMeal",
            label: "Usual meal",
            description: "Log what you usually eat now in one tap",
            minWidth: "250dp",
            minHeight: "60dp",
            targetCellWidth: 4,
            targetCellHeight: 1,
            resizeMode: "horizontal",
            updatePeriodMillis: 30 * 60 * 1000,
          },
        ],
      },
    ],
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
      "expo-speech-recognition",
      {
        microphonePermission:
          "Ripe uses the microphone so you can speak what you ate instead of typing it.",
        speechRecognitionPermission:
          "Ripe uses speech recognition to turn your spoken meal description into text.",
        androidSpeechServicePackages: [
          "com.google.android.googlequicksearchbox",
          "com.google.android.as",
          "com.google.android.tts",
        ],
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission:
          "Ripe needs access to your photos to let you import food images for calorie analysis.",
      },
    ],
    ...(process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
      ? [
          [
            "@sentry/react-native/expo",
            {
              organization: process.env.SENTRY_ORG,
              project: process.env.SENTRY_PROJECT,
              ...(process.env.SENTRY_URL ? { url: process.env.SENTRY_URL } : {}),
            },
          ] as [string, { organization: string; project: string; url?: string }],
        ]
      : ["@sentry/react-native/expo"]),
    ...(process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME
      ? [
          [
            "@react-native-google-signin/google-signin",
            { iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME },
          ] as [string, { iosUrlScheme: string }],
        ]
      : []),
  ],

  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    // The Ripe API (server/), from RIPE_API_URL (see .env.example);
    // unset, lib/api/config.ts uses a local server.
    apiUrl: process.env.RIPE_API_URL,
    // Optional RevenueCat public SDK keys for App Store / Google Play IAP.
    revenuecat: {
      iosApiKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
      androidApiKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
    },
    // Optional native Google Sign-In public client configuration.
    google: {
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
      iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME,
    },
    // Optional HMAC app-attestation secret matching server APP_ATTEST_SECRET.
    attestSecret: process.env.EXPO_PUBLIC_APP_ATTEST_SECRET,
    // Optional PostHog analytics & error tracking configuration.
    posthog: {
      apiKey: process.env.EXPO_PUBLIC_POSTHOG_API_KEY,
      host: process.env.EXPO_PUBLIC_POSTHOG_HOST,
    },
    // Optional Sentry DSN for native + JS crash & performance tracking.
    sentry: {
      dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
    },
    // Test-only routes (app/e2e/) work only in builds made with RIPE_E2E=1.
    e2e: process.env.RIPE_E2E === "1",
    eas: { projectId: easProjectId },
  },
});
