import { useMemo } from "react";
import { useTheme } from "@/context/ThemeContext";
import getColor, { type ColorName } from "./getColor";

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
