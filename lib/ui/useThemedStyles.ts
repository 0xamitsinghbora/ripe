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
  // `scheme` is deliberately a dependency the factory doesn't read: the factory
  // reads the global scheme via getColor(). An inline wrapper would let the
  // compiler drop `scheme` and freeze styles to the startup theme.
  // eslint-disable-next-line react-compiler/react-compiler -- see above
  return useMemo(factory, [factory, scheme]);
}
