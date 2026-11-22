import { useMemo } from "react";
import { useTheme } from "@/context/ThemeContext";

/**
 * Theme-reactive styles for legacy `StyleSheet.create` blocks that call
 * `getColor()`: wrap the block in a factory and call this in the component.
 * The factory re-runs when the scheme changes (ThemeProvider sets the global
 * scheme before children render, so `getColor()` inside reads the new one).
 *
 *   const makeStyles = () => StyleSheet.create({ box: { backgroundColor: getColor("surface") } });
 *   const styles = useThemedStyles(makeStyles);
 *
 * New code should prefer `useColors()` directly.
 */
export default function useThemedStyles<T>(factory: () => T): T {
  const { scheme } = useTheme();
  return useMemo(factory, [factory, scheme]);
}
