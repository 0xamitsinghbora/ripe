import { createContext, useContext, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import {
  getThemePreference,
  setThemePreference,
  type ThemePreference,
} from "@/lib/db/repositories/settingsRepository";
import { type ColorScheme } from "@/lib/ui/getColor";

type ThemeContextValue = {
  scheme: ColorScheme;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

type Props = { children: React.ReactNode };

export default function ThemeProvider({ children }: Props) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] =
    useState<ThemePreference>(getThemePreference);

  const scheme: ColorScheme =
    preference === "system" ? (systemScheme ?? "dark") : preference;

  const setPreference = (pref: ThemePreference) => {
    setThemePreference(pref);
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
