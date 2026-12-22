import type { LucideIcon } from "lucide-react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import { minTouch, radius, shadowFor } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import PressableScale from "./PressableScale";

type Props = Omit<ComponentProps<typeof PressableScale>, "children" | "style"> & {
  icon: LucideIcon;
  /** What it does, for screen readers. */
  label: string;
  /** Filled glyph, for a thing that is on (a saved recipe). */
  isOn?: boolean;
  /** Diameter in px (defaults to `minTouch`). */
  size?: number;
  /** `surface` floats on a card shadow; `fill` sits flat inside a card. */
  variant?: "surface" | "fill";
};

/** A round icon button. Works as a Popover trigger. */
export default function RoundButton({
  icon: Glyph,
  label,
  isOn = false,
  size = minTouch,
  variant = "surface",
  disabled,
  ...rest
}: Props) {
  const { color, scheme } = useColors();
  const isFill = variant === "fill";
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      {...rest}
      style={[
        styles.button,
        {
          width: size,
          height: size,
          backgroundColor: color(isFill ? "fill" : "surface"),
          ...(isFill ? undefined : { boxShadow: shadowFor("card", scheme) }),
        },
      ]}
    >
      <Glyph
        size={isFill ? 22 : 20}
        strokeWidth={isFill ? 2.4 : 2}
        color={color(disabled ? "textTertiary" : "text")}
        fill={isOn ? color("text") : "transparent"}
      />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
