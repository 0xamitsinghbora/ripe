import type en from "./translations/en.json";
export type SupportedLanguage =
  | "en"
  | "es"
  | "hi"
  | "fr"
  | "de"
  | "ja"
  | "pt"
  | "ar"
  | "he"
  | "fa";

export type LanguagePreference = SupportedLanguage | "system";

export type LanguageMeta = {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  flag: string;
  isRTL: boolean;
};

export const SUPPORTED_LANGUAGES: Record<SupportedLanguage, LanguageMeta> = {
  en: {
    code: "en",
    name: "English",
    nativeName: "English",
    flag: "🇺🇸",
    isRTL: false,
  },
  es: {
    code: "es",
    name: "Spanish",
    nativeName: "Español",
    flag: "🇪🇸",
    isRTL: false,
  },
  hi: {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    flag: "🇮🇳",
    isRTL: false,
  },
  fr: {
    code: "fr",
    name: "French",
    nativeName: "Français",
    flag: "🇫🇷",
    isRTL: false,
  },
  de: {
    code: "de",
    name: "German",
    nativeName: "Deutsch",
    flag: "🇩🇪",
    isRTL: false,
  },
  ja: {
    code: "ja",
    name: "Japanese",
    nativeName: "日本語",
    flag: "🇯🇵",
    isRTL: false,
  },
  pt: {
    code: "pt",
    name: "Portuguese",
    nativeName: "Português",
    flag: "🇧🇷",
    isRTL: false,
  },
  ar: {
    code: "ar",
    name: "Arabic",
    nativeName: "العربية",
    flag: "🇸🇦",
    isRTL: true,
  },
  he: {
    code: "he",
    name: "Hebrew",
    nativeName: "עברית",
    flag: "🇮🇱",
    isRTL: true,
  },
  fa: {
    code: "fa",
    name: "Persian",
    nativeName: "فارسی",
    flag: "🇮🇷",
    isRTL: true,
  },
};

export type InterpolationParams = {
  count?: number;
  [key: string]: string | number | undefined;
};

type Primitive = string | number | boolean | null | undefined;

export type NestedKeyOf<T> = T extends Primitive
  ? never
  : {
      [K in Extract<keyof T, string>]: T[K] extends Primitive
        ? K
        : T[K] extends Record<string, unknown>
        ? `${K}.${NestedKeyOf<T[K]>}` | K
        : K;
    }[Extract<keyof T, string>];

/** Shape of a dictionary, derived from the English source of truth. */
export type TranslationDictionary = typeof en;

export type TranslationKey =
  | NestedKeyOf<TranslationDictionary>
  | (string & {});

export type TranslateFn = (
  key: TranslationKey,
  params?: InterpolationParams,
  fallback?: string
) => string;

export type TranslationContextValue = {
  t: TranslateFn;
  language: SupportedLanguage;
  preference: LanguagePreference;
  setLanguage: (lang: LanguagePreference) => void;
  isRTL: boolean;
  systemLanguage: SupportedLanguage;
  supportedLanguages: LanguageMeta[];
};
