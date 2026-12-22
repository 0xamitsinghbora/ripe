import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Button from "./Button";
import Text from "./Text";

type Props = {
  icon?: LucideIcon;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** `secondary` when the screen already has a primary action above. */
  actionVariant?: "primary" | "secondary";
  preview?: ReactNode;
  style?: ViewStyle;
};

/**
 * What a screen says before it has anything to show. One accent glyph (or a
 * ghost preview of the content to come), a title, one sentence, one action.
 */
export default function EmptyState({
  icon: Glyph,
  title,
  message,
  actionLabel,
  onAction,
  actionVariant = "primary",
  preview,
  style,
}: Props) {
  const { color } = useColors();
  // With a preview, words lead and the sketch follows, left-aligned like the
  // list it stands in for, so the explanation is never pushed below the fold.
  if (preview) {
    return (
      <View style={[styles.wrap, styles.wrapStart, style]}>
        <View style={styles.text}>
          <Text variant="headline">{title}</Text>
          {message ? (
            <Text variant="subhead" tone="textSecondary">
              {message}
            </Text>
          ) : null}
        </View>
        {preview}
        {actionLabel && onAction ? (
          <Button size="sm" variant={actionVariant} onPress={onAction} style={styles.button}>
            {actionLabel}
          </Button>
        ) : null}
      </View>
    );
  }
  return (
    <View style={[styles.wrap, style]}>
      {Glyph ? (
          <View style={[styles.tile, { backgroundColor: color("accentSoft") }]}>
            <Glyph size={22} strokeWidth={2} color={color("accent")} />
          </View>
        ) : null}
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
        <Button size="sm" variant={actionVariant} onPress={onAction} style={styles.button}>
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapStart: {
    alignItems: "stretch",
  },
  wrap: {
    alignItems: "center",
    gap: space.md,
    paddingVertical: space["2xl"],
    paddingHorizontal: space["2xl"],
  },
  tile: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.xs,
    ...continuousCurve,
  },
  text: {
    gap: space.xs,
    alignSelf: "stretch",
  },
  center: {
    textAlign: "center",
  },
  button: {
    marginTop: space.xs,
    paddingHorizontal: space["2xl"],
  },
});
