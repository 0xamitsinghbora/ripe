import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useEffect,
} from "react";
import {
  createTranslator,
  detectSystemLanguage,
  resolveActiveLanguage,
  setGlobalLanguagePreference,
  t as staticT,
} from "./engine";
import { syncI18nRTL } from "./rtl";
import {
  SUPPORTED_LANGUAGES,
  type LanguagePreference,
  type TranslationContextValue,
} from "./types";
import {
  getUserLanguage,
  setUserLanguage as persistUserLanguage,
} from "../db/repositories/settingsRepository";

const TranslationContext = createContext<TranslationContextValue | null>(null);

type Props = {
  children: React.ReactNode;
};

export function TranslationProvider({ children }: Props) {
  const [preference, setPreferenceState] = useState<LanguagePreference>(() => {
    const stored = getUserLanguage();
    setGlobalLanguagePreference(stored);
    return stored;
  });

  const activeLanguage = useMemo(
    () => resolveActiveLanguage(preference),
    [preference]
  );

  const setLanguage = useCallback((newPref: LanguagePreference) => {
    persistUserLanguage(newPref);
    setGlobalLanguagePreference(newPref);
    setPreferenceState(newPref);
  }, []);

  const t = useMemo(() => createTranslator(activeLanguage), [activeLanguage]);

  useEffect(() => {
    const meta = SUPPORTED_LANGUAGES[activeLanguage] ?? SUPPORTED_LANGUAGES.en;
    syncI18nRTL(meta?.isRTL ?? false);
  }, [activeLanguage]);

  const value: TranslationContextValue = useMemo(() => {
    const meta = SUPPORTED_LANGUAGES[activeLanguage] ?? SUPPORTED_LANGUAGES.en;
    return {
      t,
      language: activeLanguage,
      preference,
      setLanguage,
      isRTL: meta.isRTL,
      systemLanguage: detectSystemLanguage(),
      supportedLanguages: Object.values(SUPPORTED_LANGUAGES),
    };
  }, [activeLanguage, preference, setLanguage, t]);

  return React.createElement(
    TranslationContext.Provider,
    { value },
    children
  );
}

export function useTranslation(): TranslationContextValue {
  const context = useContext(TranslationContext);
  if (!context) {
    // Fallback for calls outside TranslationProvider
    const active = resolveActiveLanguage();
    const meta = SUPPORTED_LANGUAGES[active] ?? SUPPORTED_LANGUAGES.en;
    return {
      t: staticT,
      language: active,
      preference: getUserLanguage(),
      setLanguage: (pref) => {
        persistUserLanguage(pref);
      },
      isRTL: meta.isRTL,
      systemLanguage: detectSystemLanguage(),
      supportedLanguages: Object.values(SUPPORTED_LANGUAGES),
    };
  }
  return context;
}
