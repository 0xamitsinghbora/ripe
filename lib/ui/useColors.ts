import { useMemo } from "react";
import { useTheme } from "@/context/ThemeContext";
import getColor, { type ColorName, type ColorScheme } from "./getColor";

export type { ColorScheme };

export default function useColors() {
  const { scheme } = useTheme();

  return useMemo(
    () => ({
      scheme,
      color: (name: ColorName, opacity?: number) =>
        getColor(name, opacity, scheme),
    }),
    [scheme],
  );
}
