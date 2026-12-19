import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { space } from "@/lib/ui/tokens";
import useLargeText from "@/lib/ui/useLargeText";

type Props = { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> };

/** Cards side by side, one under the other when the phone's text is large. */
export default function StackRow({ children, gap = space.sm, style }: Props) {
  const isLarge = useLargeText();
  return <View style={[isLarge ? null : styles.row, { gap }, style]}>{children}</View>;
}

const styles = StyleSheet.create({ row: { flexDirection: "row" } });
