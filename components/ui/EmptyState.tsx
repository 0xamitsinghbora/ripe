import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Button from "./Button";
import Text from "./Text";

type Props = {
  icon: LucideIcon;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** `secondary` when the screen already has a primary action above. */
  actionVariant?: "primary" | "secondary";
  style?: ViewStyle;
};

/** Icon tile, headline, one sentence, optional pill action. */
export default function EmptyState({
  icon: Glyph,
  title,
  message,
  actionLabel,
  onAction,
  actionVariant = "primary",
  style,
}: Props) {
  const { color } = useColors();
  return (
    <View style={[styles.wrap, style]}>
      <View style={[styles.tile, { backgroundColor: color("fill") }]}>
        <Glyph size={28} strokeWidth={1.75} color={color("textSecondary")} />
      </View>
      <View style={styles.text}>
        <Text variant="headline" style={styles.center}>
          {title}
        </Text>
        {message ? (
          <Text variant="subhead" tone="textSecondary" style={styles.center}>
            {message}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Button size="sm" variant={actionVariant} onPress={onAction} style={styles.button} textProps={{ style: styles.buttonText }}>
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    gap: space.lg,
    paddingVertical: space["2xl"],
    paddingHorizontal: space.xl,
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    gap: space.xs,
    alignSelf: "stretch",
  },
  center: {
    textAlign: "center",
  },
  button: {
    alignSelf: "stretch",
    paddingHorizontal: space.xl,
  },
  buttonText: {
    width: "100%",
  },
});
