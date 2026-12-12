import { useMemo } from "react";
import { useTheme } from "@/context/ThemeContext";
import baseGetColor, { type ColorName } from "@/lib/ui/getColor";

/**
 * A `getColor` bound to the current scheme, for legacy components that call
 * `getColor()` while rendering. Shadow the import with it:
 *
 *   const getColor = useLegacyColor();
 *
 * Why: the React Compiler memoizes `getColor("text")` (constant arguments), so
 * a theme switch never reached those calls. This function's identity changes
 * with the scheme, which the compiler sees as a dependency. It is a worklet,
 * so it also works inside animated styles. New code should use `useColors()`.
 */
export default function useLegacyColor() {
  const { scheme } = useTheme();
  return useMemo(
    () => (name: ColorName, opacity?: number) => {
      "worklet";
      return baseGetColor(name, opacity, scheme);
    },
    [scheme],
  );
}
