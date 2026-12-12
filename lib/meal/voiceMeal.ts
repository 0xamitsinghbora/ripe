import type { SupportedLanguage } from "../i18n/types";

/**
 * Common Indian foods and household measures passed as recognition hints
 * so OS speech-to-text favors "katori", "dal", "roti" over soundalikes.
 */
export const INDIAN_FOOD_SPEECH_HINTS: string[] = [
  "roti",
  "chapati",
  "phulka",
  "paratha",
  "katori",
  "dal",
  "chawal",
  "rajma",
  "chole",
  "paneer",
  "idli",
  "dosa",
  "sambar",
  "poha",
  "upma",
  "curd",
  "dahi",
  "chaas",
  "lassi",
  "biryani",
  "pulao",
  "khichdi",
  "sabzi",
  "bhurji",
  "thepla",
  "dhokla",
  "chai",
];

const DEFAULT_SPEECH_LOCALES: Record<SupportedLanguage, string> = {
  en: "en-IN",
  hi: "hi-IN",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  ja: "ja-JP",
  pt: "pt-BR",
  ar: "ar-SA",
  he: "he-IL",
  fa: "fa-IR",
};

const ERROR_KEYS: Record<string, string> = {
  "not-allowed": "manualMeal.voicePermission",
  "no-speech": "manualMeal.voiceNoSpeech",
  "speech-timeout": "manualMeal.voiceNoSpeech",
  network: "manualMeal.voiceOffline",
  "language-not-supported": "manualMeal.voiceLanguage",
  unavailable: "manualMeal.voiceUnavailable",
  "service-not-allowed": "manualMeal.voiceUnavailable",
};

/** Picks a BCP-47 speech locale matching the app language (India-first defaults). */
export function speechLocaleFor(language: SupportedLanguage, systemTag?: string): string {
  const cleanTag = systemTag?.trim();
  if (cleanTag) {
    const base = cleanTag.split(/[-_]/)[0]?.toLowerCase();
    if (base === language && cleanTag.includes("-")) return cleanTag;
  }
  return DEFAULT_SPEECH_LOCALES[language];
}

/** Joins dictated text onto whatever the user had already typed. */
export function mergeSpeechTranscript(prefix: string, spoken: string): string {
  const clean = spoken.trim();
  if (!clean) return prefix;
  if (!prefix.trim()) return clean;
  return /[\s,]$/.test(prefix) ? `${prefix}${clean}` : `${prefix} ${clean}`;
}

/** Maps a speech recognition error code to its i18n message key. */
export function voiceErrorKey(code: string): string {
  return ERROR_KEYS[code] ?? "manualMeal.voiceFailed";
}
