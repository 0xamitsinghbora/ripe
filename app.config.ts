import type { ExpoConfig } from "expo/config";

// Google sign-in (@react-native-google-signin). The iOS URL scheme is the iOS
// OAuth client id reversed (com.googleusercontent.apps.<id>); the plugin
// refuses to build without it, so it's only added once configured.
const googleIosUrlScheme = process.env.GOOGLE_IOS_URL_SCHEME;

// The EAS project (expo.dev) this app builds and publishes OTA updates under.
// Used for both extra.eas.projectId and the updates URL below.
const easProjectId = "b6b14f63-060b-4646-bede-852677999973"; // @0xamitsinghbora/ripe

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
  // code can't be pushed to an old binary. Publish with `npm run update:prod`.
  runtimeVersion: process.env.EXPO_DEV_RUNTIME ?? { policy: "fingerprint" },
  updates: {
    url: `https://u.expo.dev/${easProjectId}`,
    // Check at each cold start, but don't hold the splash screen for it: a
    // downloaded update is applied on the following launch.
    checkAutomatically: "ON_LOAD",
    fallbackToCacheTimeout: 0,
  },
  ios: {
    bundleIdentifier: "com.ripe.app",
    supportsTablet: false,
    // Sign in with Apple capability (expo-apple-authentication).
    usesAppleSignIn: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: "com.ripe.app",
    adaptiveIcon: {
      foregroundImage: "./assets/images/adaptive-icon.png",
      monochromeImage: "./assets/images/adaptive-icon-monochrome.png",
      backgroundColor: "#0E0E10",
    },
    edgeToEdgeEnabled: true,
    // Health Connect data types read and written (lib/health/healthConnect.ts).
    // Each must also be declared in the Play Console's health apps form.
    permissions: [
      "android.permission.health.READ_STEPS",
      "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
      "android.permission.health.READ_EXERCISE",
      "android.permission.health.READ_WEIGHT",
      "android.permission.health.WRITE_NUTRITION",
    ],
  },
  plugins: [
    "expo-secure-store",
    "expo-router",
    "expo-apple-authentication",
    ...(googleIosUrlScheme
      ? [
          [
            "@react-native-google-signin/google-signin",
            { iosUrlScheme: googleIosUrlScheme },
          ] as [string, object],
        ]
      : []),
    "expo-localization",
    "expo-asset",
    "expo-updates",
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
            description: "Calories left today, with quick log buttons",
            minWidth: "180dp",
            minHeight: "110dp",
            targetCellWidth: 3,
            targetCellHeight: 2,
            resizeMode: "horizontal|vertical",
            // The app also redraws it whenever a meal is logged.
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
      // Uploads source maps and native debug symbols on release builds.
      // Needs SENTRY_AUTH_TOKEN in the build environment (an EAS secret);
      // without it the upload step fails the build. Set
      // SENTRY_DISABLE_AUTO_UPLOAD=true to build without uploading.
      "@sentry/react-native/expo",
      {
        url: "https://sentry.io/",
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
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
    // Defaults to the hosted server; set RIPE_API_URL=http://localhost:8000
    // to point a dev build at a local one.
    apiUrl: process.env.RIPE_API_URL ?? "https://ripe-api-3tqq.onrender.com",
    // Product analytics and session replay. The project token is public by
    // design (it can only send events). Unset = analytics off.
    posthogKey: process.env.POSTHOG_PROJECT_TOKEN,
    posthogHost: process.env.POSTHOG_HOST ?? "https://us.i.posthog.com",
    // RevenueCat's public Google Play SDK key (goog_...). Public by design:
    // it can only start purchases, the server decides who is Pro. Unset =
    // no paywall (everyone stays on the free allowance).
    revenueCatAndroidKey: process.env.REVENUECAT_ANDROID_API_KEY,
    // Sentry crash reporting. The DSN is public by design (it can only send
    // events). Unset = crash reporting off (PostHog error tracking takes over).
    sentryDsn: process.env.SENTRY_DSN,
    // Google sign-in OAuth client ids (Google Cloud > Credentials). Public by
    // design. The Web client id is what ID tokens are issued for, so the server
    // lists it in GOOGLE_CLIENT_IDS. Unset = the Google button is hidden.
    googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID,
    googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID,
    eas: { projectId: easProjectId },
  },
});
