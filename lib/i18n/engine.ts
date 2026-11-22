import * as Localization from "expo-localization";
import en from "./translations/en.json";
import es from "./translations/es.json";
import hi from "./translations/hi.json";
import fr from "./translations/fr.json";
import de from "./translations/de.json";
import ja from "./translations/ja.json";
import pt from "./translations/pt.json";
import ar from "./translations/ar.json";
import he from "./translations/he.json";
import fa from "./translations/fa.json";

import {
  SUPPORTED_LANGUAGES,
  type InterpolationParams,
  type LanguagePreference,
  type SupportedLanguage,
  type TranslateFn,
  type TranslationDictionary,
  type TranslationKey,
} from "./types";

export * from "./types";

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDictionary> = {
  en: en as TranslationDictionary,
  es: es as TranslationDictionary,
  hi: hi as TranslationDictionary,
  fr: fr as TranslationDictionary,
  de: de as TranslationDictionary,
  ja: ja as TranslationDictionary,
  pt: pt as TranslationDictionary,
  ar: ar as TranslationDictionary,
  he: he as TranslationDictionary,
  fa: fa as TranslationDictionary,
};

let activePreference: LanguagePreference = "system";

export function setGlobalLanguagePreference(pref: LanguagePreference): void {
  activePreference = pref;
}

export function getGlobalLanguagePreference(): LanguagePreference {
  return activePreference;
}

/**
 * Detects the device system language using expo-localization.
 * Falls back to "en" if the system language is not supported.
 */
export function detectSystemLanguage(): SupportedLanguage {
  try {
    const locales = Localization.getLocales();
    if (locales && locales.length > 0) {
      for (const locale of locales) {
        const langCode = locale.languageCode?.toLowerCase();
        if (langCode && langCode in SUPPORTED_LANGUAGES) {
          return langCode as SupportedLanguage;
        }
        const tag = (locale.languageTag ?? "").toLowerCase();
        if (tag) {
          const prefix = tag.split(/[-_]/)[0];
          if (prefix in SUPPORTED_LANGUAGES) {
            return prefix as SupportedLanguage;
          }
        }
      }
    }
  } catch {
    // Fail safe fallback
  }
  return "en";
}

/**
 * Resolves the active language following the hierarchy:
 * user preference (if set & not 'system') -> system detected -> 'en' fallback.
 */
export function resolveActiveLanguage(
  userPreference?: LanguagePreference
): SupportedLanguage {
  const pref = userPreference ?? activePreference;
  if (pref && pref !== "system" && pref in SUPPORTED_LANGUAGES) {
    return pref;
  }
  return detectSystemLanguage();
}

const pluralRulesCache = new Map<SupportedLanguage, Intl.PluralRules>();

type PluralCategory = "zero" | "one" | "two" | "few" | "many" | "other";

function fallbackPluralCategory(lang: string, count: number): PluralCategory {
  if (lang === "ja") return "other";
  if (lang === "fr") {
    return count >= 0 && count < 2 ? "one" : "other";
  }
  if (lang === "ar") {
    if (count === 0) return "zero";
    if (count === 1) return "one";
    if (count === 2) return "two";
    const mod100 = count % 100;
    if (mod100 >= 3 && mod100 <= 10) return "few";
    if (mod100 >= 11 && mod100 <= 99) return "many";
    return "other";
  }
  return count === 1 ? "one" : "other";
}

/**
 * Retrieves cached Intl.PluralRules instance for cardinal pluralization.
 * Hermes on Android does not natively implement Intl.PluralRules, so we
 * provide a zero-crash, robust fallback selector.
 */
export function getPluralRule(lang: SupportedLanguage): { select: (n: number) => string } {
  try {
    if (
      typeof Intl !== "undefined" &&
      typeof (Intl as unknown as { PluralRules?: unknown }).PluralRules === "function"
    ) {
      let rule = pluralRulesCache.get(lang);
      if (!rule) {
        rule = new Intl.PluralRules(lang);
        pluralRulesCache.set(lang, rule);
      }
      return rule;
    }
  } catch {
    // Hermes fallback
  }
  return {
    select: (count: number) => fallbackPluralCategory(lang, count),
  };
}

/**
 * Traverses a nested object by dot-delimited path.
 */
function getNestedValue(
  obj: unknown,
  path: string
): string | Record<string, unknown> | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const parts = path.split(".");
  let curr: unknown = obj;
  for (const part of parts) {
    if (curr == null || typeof curr !== "object") return undefined;
    curr = (curr as Record<string, unknown>)[part];
  }
  return curr as string | Record<string, unknown> | undefined;
}

/**
 * Replaces `{var}` placeholders with corresponding parameter values.
 */
export function interpolate(
  template: string,
  params?: InterpolationParams
): string {
  if (!template || typeof template !== "string") return "";
  if (!params) return template;
  const paramMap = params as Record<string, string | number | undefined>;
  return template.replace(/\{(\w+)\}/g, (match: string, key: string) => {
    const val = paramMap[key];
    return val !== undefined ? String(val) : match;
  });
}

/**
 * Looks up a translation key with plural support in a specific dictionary.
 */
function lookupRawString(
  lang: SupportedLanguage,
  key: string,
  params?: InterpolationParams
): string | undefined {
  const dict = TRANSLATIONS[lang] ?? TRANSLATIONS.en;
  if (!dict) return undefined;

  // Check if count parameter is provided for cardinal pluralization
  if (params?.count !== undefined) {
    const pluralCategory = getPluralRule(lang).select(Number(params.count));

    // 1. Plural object support: { key: { one: "...", other: "..." } }
    const pluralObj = getNestedValue(dict, key);
    if (pluralObj && typeof pluralObj === "object") {
      const rec = pluralObj as Record<string, unknown>;
      if (typeof rec[pluralCategory] === "string") {
        return rec[pluralCategory] as string;
      }
      if (typeof rec.other === "string") {
        return rec.other as string;
      }
      if (typeof rec.one === "string") {
        return rec.one as string;
      }
    }

    // 2. Suffixed key support: key_one, key_other
    const suffixedVal = getNestedValue(dict, `${key}_${pluralCategory}`);
    if (typeof suffixedVal === "string") {
      return suffixedVal;
    }
    const otherSuffixed = getNestedValue(dict, `${key}_other`);
    if (typeof otherSuffixed === "string") {
      return otherSuffixed;
    }
  }

  const val = getNestedValue(dict, key);
  if (typeof val === "string") {
    return val;
  }
  return undefined;
}

/**
 * Creates a translation function pinned to a specific language with
 * automatic safe fallback chain: lang -> system -> en -> fallback string.
 */
export function createTranslator(lang: SupportedLanguage): TranslateFn {
  const systemLang = detectSystemLanguage();
  return (
    key: TranslationKey,
    params?: InterpolationParams,
    fallback?: string
  ): string => {
    // 1. Check target language
    let template = lookupRawString(lang, key, params);

    // 2. Fallback to system language
    if (template === undefined && lang !== systemLang) {
      template = lookupRawString(systemLang, key, params);
    }

    // 3. Fallback to English
    if (template === undefined && lang !== "en") {
      template = lookupRawString("en", key, params);
    }

    // 4. Fallback to user provided fallback or key
    if (template === undefined) {
      return fallback !== undefined ? interpolate(fallback, params) : key;
    }

    return interpolate(template, params);
  };
}

/**
 * Static translation function using currently resolved language.
 */
export function t(
  key: TranslationKey,
  params?: InterpolationParams,
  fallback?: string
): string {
  const activeLang = resolveActiveLanguage();
  const translator = createTranslator(activeLang);
  return translator(key, params, fallback);
}
