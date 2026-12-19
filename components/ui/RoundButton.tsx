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
};

/** A round icon button on its own small card. Works as a Popover trigger. */
export default function RoundButton({ icon: Glyph, label, isOn = false, ...rest }: Props) {
  const { color, scheme } = useColors();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      {...rest}
      style={[styles.button, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}
    >
      <Glyph size={20} strokeWidth={2} color={color("text")} fill={isOn ? color("text") : "transparent"} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { width: minTouch, height: minTouch, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
