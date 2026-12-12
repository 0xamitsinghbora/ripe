import { Platform } from "react-native";
import type {
  ExpoSpeechRecognitionErrorCode,
  ExpoSpeechRecognitionModuleType,
  ExpoSpeechRecognitionOptions,
} from "expo-speech-recognition/build/ExpoSpeechRecognitionModule.types";
import { MAX_BIASING_STRINGS } from "@/shared/planning";

const GOOGLE_SPEECH_SERVICE_PACKAGE = "com.google.android.tts";
const GOOGLE_AI_SPEECH_PACKAGE = "com.google.android.as";

const RETRYABLE_OVERRIDDEN_ERRORS = new Set<ExpoSpeechRecognitionErrorCode>([
  "language-not-supported",
  "service-not-allowed",
  "client",
  "audio-capture",
]);

type RecognitionCapabilities = {
  preferredAndroidService: string | undefined;
  supportsOnDevice: boolean;
  installedLocales: string[];
};

let cachedCapabilitiesPromise: Promise<RecognitionCapabilities> | null = null;

function normalizeLocale(tag: string): string {
  return tag.trim().replace(/_/g, "-").toLowerCase();
}

function findInstalledLocale(targetLang: string, installedLocales: string[]): string | undefined {
  if (installedLocales.length === 0) return undefined;
  const targetNorm = normalizeLocale(targetLang);
  const exact = installedLocales.find((loc) => normalizeLocale(loc) === targetNorm);
  if (exact) return exact;

  const targetBase = targetNorm.split("-")[0];
  if (!targetBase) return undefined;
  return installedLocales.find((loc) => normalizeLocale(loc).split("-")[0] === targetBase);
}

async function readRecognitionCapabilities(
  speechModule: ExpoSpeechRecognitionModuleType,
): Promise<RecognitionCapabilities> {
  const supportsOnDevice = speechModule.supportsOnDeviceRecognition();

  if (Platform.OS !== "android") {
    let installedLocales: string[] = [];
    if (supportsOnDevice) {
      try {
        const res = await speechModule.getSupportedLocales({});
        installedLocales = res.installedLocales;
      } catch {
        installedLocales = [];
      }
    }
    return { preferredAndroidService: undefined, supportsOnDevice, installedLocales };
  }

  const services = speechModule.getSpeechRecognitionServices();
  const preferredAndroidService = services.includes(GOOGLE_SPEECH_SERVICE_PACKAGE)
    ? GOOGLE_SPEECH_SERVICE_PACKAGE
    : services.includes(GOOGLE_AI_SPEECH_PACKAGE)
      ? GOOGLE_AI_SPEECH_PACKAGE
      : undefined;

  let installedLocales: string[] = [];
  if (supportsOnDevice) {
    try {
      const res = await speechModule.getSupportedLocales({});
      installedLocales = res.installedLocales;
    } catch {
      installedLocales = [];
    }
  }

  return { preferredAndroidService, supportsOnDevice, installedLocales };
}

function getCapabilities(
  speechModule: ExpoSpeechRecognitionModuleType,
): Promise<RecognitionCapabilities> {
  cachedCapabilitiesPromise ??= readRecognitionCapabilities(speechModule);
  return cachedCapabilitiesPromise;
}

export type ResolvedSpeechOptions = {
  /** Preferred OS/Google speech recognition options. */
  primary: ExpoSpeechRecognitionOptions;
  /** Default OS recognizer options to retry if the service-package override errors. */
  fallback: ExpoSpeechRecognitionOptions;
  /** On-device fallback options to try when a network error occurs and offline pack exists. */
  offlineFallback: ExpoSpeechRecognitionOptions | null;
  /** Whether `primary` applies a service/on-device override over `fallback`. */
  hasOverride: boolean;
};

/**
 * Builds `VoiceLoggerService` start options using the platform's best 0 MB
 * OS-native speech engine:
 * - Explicit `en-IN` / user accent locale
 * - `requiresOnDeviceRecognition: false` on Android primary (network-backed Google OS accuracy)
 * - `maxAlternatives: 5` so domain reranking & LLM phonetic recovery can inspect all candidates
 * - `EXTRA_LANGUAGE_MODEL: "web_search"` for short gym/diet entity phrases
 * - Targets `com.google.android.tts` (or `com.google.android.as`) to prevent OEM hijacking
 */
export async function resolveSpeechOptions(
  speechModule: ExpoSpeechRecognitionModuleType,
  params: {
    lang: string;
    continuous: boolean;
    contextualStrings: readonly string[];
  },
): Promise<ResolvedSpeechOptions> {
  const boundedHints = params.contextualStrings.slice(0, MAX_BIASING_STRINGS);
  const nativeContinuous = Platform.OS === "android" ? false : params.continuous;
  const fallback: ExpoSpeechRecognitionOptions = {
    lang: params.lang,
    interimResults: true,
    continuous: nativeContinuous,
    maxAlternatives: 5,
    requiresOnDeviceRecognition: false,
    addsPunctuation: true,
    contextualStrings: boundedHints,
    ...(Platform.OS === "ios"
      ? { iosTaskHint: "dictation" as const }
      : {
          androidIntentOptions: {
            EXTRA_LANGUAGE_MODEL: "web_search",
            EXTRA_MASK_OFFENSIVE_WORDS: false,
          },
        }),
  };

  const caps = await getCapabilities(speechModule);
  const installedMatch = findInstalledLocale(params.lang, caps.installedLocales);

  const offlineFallback: ExpoSpeechRecognitionOptions | null =
    caps.supportsOnDevice && installedMatch
      ? {
          ...fallback,
          lang: installedMatch,
          requiresOnDeviceRecognition: true,
          ...(Platform.OS === "android"
            ? {
                androidIntentOptions: {
                  EXTRA_LANGUAGE_MODEL: "web_search",
                  EXTRA_ENABLE_BIASING_DEVICE_CONTEXT: true,
                  EXTRA_HIDE_PARTIAL_TRAILING_PUNCTUATION: true,
                  EXTRA_MASK_OFFENSIVE_WORDS: false,
                },
              }
            : {}),
        }
      : null;

  if (Platform.OS === "ios") {
    if (offlineFallback) {
      return {
        primary: offlineFallback,
        fallback,
        offlineFallback,
        hasOverride: true,
      };
    }
    return { primary: fallback, fallback, offlineFallback: null, hasOverride: false };
  }

  if (caps.preferredAndroidService) {
    return {
      primary: {
        ...fallback,
        androidRecognitionServicePackage: caps.preferredAndroidService,
      },
      fallback,
      offlineFallback,
      hasOverride: true,
    };
  }

  return { primary: fallback, fallback, offlineFallback, hasOverride: false };
}

/**
 * Picks a fallback option set when the active recognizer fails with a
 * recoverable service or network error.
 */
export function selectFallbackOptions(
  error: ExpoSpeechRecognitionErrorCode,
  resolved: ResolvedSpeechOptions,
  alreadyRetried: boolean,
): ExpoSpeechRecognitionOptions | null {
  if (alreadyRetried) return null;
  if (error === "network" && resolved.offlineFallback) {
    return resolved.offlineFallback;
  }
  if (resolved.hasOverride && RETRYABLE_OVERRIDDEN_ERRORS.has(error)) {
    return resolved.fallback;
  }
  return null;
}
