import useColors from "@/lib/ui/useColors";
import { continuousCurve, familyFor, radius, shadowFor, space, type FamilyKey } from "@/lib/ui/tokens";
import { View, type ViewProps } from "react-native";
import { TintInkContext } from "./TintInkContext";

type Props = ViewProps & {
  children?: React.ReactNode;
  /** Inner padding. `none` for lists/media that bleed to the edge. */
  padding?: "none" | "md" | "lg";
  /** `raised` for elements floating above other surfaces. */
  tone?: "default" | "raised" | "fill";
  /** A colour family: pale background, no shadow, and child `Text` in the family ink. */
  tint?: FamilyKey;
};

/**
 * A card: radius 26, with a soft contact shadow in light and only a hairline
 * edge in dark. `tint` makes it a flat card in one colour family.
 */
export default function Surface({
  children,
  padding = "lg",
  tone = "default",
  tint,
  style,
  ...props
}: Props) {
  const { color, scheme } = useColors();
  const family = tint ? familyFor(scheme, tint) : undefined;
  const bg =
    family?.tint ??
    (tone === "raised" ? color("surfaceRaised") : tone === "fill" ? color("fill") : color("surface"));
  const flat = family !== undefined || tone === "fill";

  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: radius.lg,
          padding: padding === "none" ? 0 : padding === "md" ? space.md : space.lg,
          overflow: padding === "none" ? "hidden" : undefined,
          // Callers that reserve a border width get no visible line until they colour it.
          borderColor: "transparent",
          boxShadow: flat ? undefined : shadowFor("card", scheme),
        },
        continuousCurve,
        style,
      ]}
      {...props}
    >
      {family ? <TintInkContext value={family.ink}>{children}</TintInkContext> : children}
    </View>
  );
}
