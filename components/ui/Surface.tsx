import useColors from "@/lib/ui/useColors";
import { continuousCurve, radius, shadows, space } from "@/lib/ui/tokens";
import { View, type ViewProps } from "react-native";

type Props = ViewProps & {
  children?: React.ReactNode;
  /** Inner padding. `none` for lists/media that bleed to the edge. */
  padding?: "none" | "md" | "lg";
  /** `raised` for elements floating above other surfaces. */
  tone?: "default" | "raised" | "fill";
};

/**
 * A rounded block on the screen background. Never a border: a white card
 * lifts off the oat background with a soft two-layer shadow (light mode only;
 * in dark mode the surface tone does the separating). `fill` sits flat.
 */
export default function Surface({
  children,
  padding = "lg",
  tone = "default",
  style,
  ...props
}: Props) {
  const { color, scheme } = useColors();
  const bg =
    tone === "raised" ? color("surfaceRaised") : tone === "fill" ? color("fill") : color("surface");

  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: radius.lg,
          padding: padding === "none" ? 0 : padding === "md" ? space.md : space.lg,
          overflow: padding === "none" ? "hidden" : undefined,
          boxShadow: tone !== "fill" && scheme !== "dark" ? shadows.card : undefined,
        },
        continuousCurve,
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}
