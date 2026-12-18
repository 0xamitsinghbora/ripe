import useColors from "@/lib/ui/useColors";
import { continuousCurve, radius, shadows, space } from "@/lib/ui/tokens";
import { StyleSheet, View, type ViewProps } from "react-native";

type Props = ViewProps & {
  children?: React.ReactNode;
  /** Inner padding. `none` for lists/media that bleed to the edge. */
  padding?: "none" | "md" | "lg";
  /** `raised` for elements floating above other surfaces. */
  tone?: "default" | "raised" | "fill";
};

/**
 * A rounded bento card on the screen background. In dark mode, Graphite
 * surfaces separate from the Night canvas by tone and a subtle hairline edge;
 * in light mode, a crisp contact shadow lifts cards off the canvas.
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
  const isDarkCard = scheme === "dark" && tone !== "fill";

  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: radius.lg,
          padding: padding === "none" ? 0 : padding === "md" ? space.md : space.lg,
          overflow: padding === "none" ? "hidden" : undefined,
          borderWidth: isDarkCard ? StyleSheet.hairlineWidth : undefined,
          borderColor: isDarkCard
            ? tone === "raised"
              ? color("text", 0.12)
              : color("border", 0.65)
            : undefined,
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
