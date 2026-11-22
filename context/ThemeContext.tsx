import { createContext, useContext, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { storage } from "@/lib/storage/mmkv";
import { setGlobalScheme, type ColorScheme } from "@/lib/ui/getColor";

type ThemePreference = "system" | "light" | "dark";

type ThemeContextValue = {
  scheme: ColorScheme;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
};

const STORAGE_KEY = "theme_preference";

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getStoredPreference(): ThemePreference {
  const stored = storage.getString(STORAGE_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return "system";
}

type Props = { children: React.ReactNode };

export default function ThemeProvider({ children }: Props) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] =
    useState<ThemePreference>(getStoredPreference);

  const scheme: ColorScheme =
    preference === "system" ? (systemScheme ?? "light") : preference;

  // Synchronously, before children render: legacy render-time `getColor()`
  // calls read this global, and an effect would run one render too late.
  setGlobalScheme(scheme);

  const setPreference = (pref: ThemePreference) => {
    storage.set(STORAGE_KEY, pref);
    setPreferenceState(pref);
  };

  const value = useMemo(
    () => ({ scheme, preference, setPreference }),
    [scheme, preference],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
