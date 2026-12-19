import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { PlusIcon, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Button from "./Button";
import PressableScale from "./PressableScale";
import Text from "./Text";

type Props = {
  icon?: LucideIcon;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** `secondary` when the screen already has a primary action above. */
  actionVariant?: "primary" | "secondary";
  /**
   * A sketch of what will live here once there's content (see `GhostCard`).
   * Replaces the icon: showing the shape of the thing teaches more than a glyph.
   */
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

/**
 * A dashed, skeletal stand-in for a card that doesn't exist yet: a dot and
 * title bar, then `lines` of body. Language-neutral, so no sample copy.
 * With `actionLabel`, the sketch is the button: tap the empty slot to fill it.
 */
export function GhostCard({
  lines = 2,
  actionLabel,
  onPress,
  style,
}: {
  lines?: number;
  actionLabel?: string;
  onPress?: () => void;
  style?: ViewStyle;
}) {
  const { color } = useColors();
  const bar = color("textTertiary", 0.22);
  const sketch = (
    <>
      <View style={styles.ghostTitle}>
        <View style={[styles.ghostDot, { backgroundColor: color("accent", 0.45) }]} />
        <View style={[styles.ghostBar, { width: "42%", height: 10, backgroundColor: color("textTertiary", 0.32) }]} />
      </View>
      {Array.from({ length: lines }, (_, i) => (
        <View
          key={i}
          style={[styles.ghostBar, { width: i === lines - 1 ? "58%" : "86%", backgroundColor: bar }]}
        />
      ))}
    </>
  );
  if (actionLabel && onPress) {
    return (
      <PressableScale
        scaleTo={0.98}
        feedback="light"
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={onPress}
        style={[styles.ghost, { borderColor: color("accent", 0.5) }, style]}
      >
        <View importantForAccessibility="no-hide-descendants" style={styles.ghostSketch}>
          {sketch}
        </View>
        <View style={styles.ghostAction}>
          <PlusIcon size={16} strokeWidth={2.25} color={color("accent")} />
          <Text variant="subhead" weight="600" tone="accent">
            {actionLabel}
          </Text>
        </View>
      </PressableScale>
    );
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.ghost, { borderColor: color("textTertiary", 0.35) }, style]}
    >
      {sketch}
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
  ghost: {
    alignSelf: "stretch",
    gap: space.sm,
    padding: space.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: radius.lg,
    ...continuousCurve,
  },
  ghostSketch: {
    gap: space.sm,
  },
  ghostAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingTop: space.sm,
  },
  ghostTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    marginBottom: 2,
  },
  ghostDot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
  },
  ghostBar: {
    height: 8,
    borderRadius: radius.full,
  },
});
