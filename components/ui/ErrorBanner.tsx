import { AlertCircleIcon, XIcon } from "lucide-react-native";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Button from "./Button";
import PressableScale from "./PressableScale";
import Surface from "./Surface";
import Text from "./Text";
import { useTranslation } from "@/lib/i18n";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  tone?: "danger" | "warning";
  style?: StyleProp<ViewStyle>;
};

/**
 * Inline error: a plain card with a tinted icon badge — the tone lives in the
 * badge, not a pink box with a border — plus an optional Retry and dismiss.
 */
export default function ErrorBanner({
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
  tone = "danger",
  style,
}: Props) {
  const { color } = useColors();
  const { t } = useTranslation();

  return (
    <Surface
      padding="md"
      accessibilityRole="alert"
      style={[styles.banner, style]}
    >
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: color(tone, 0.12) }]}>
          <AlertCircleIcon size={18} strokeWidth={2} color={color(tone)} />
        </View>
        <View style={styles.body}>
          {title ? (
            <Text variant="subhead" weight="600">
              {title}
            </Text>
          ) : null}
          <Text variant="subhead" tone={title ? "textSecondary" : "text"}>
            {message}
          </Text>
        </View>
        {onDismiss ? (
          <PressableScale
            feedback="light"
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            onPress={onDismiss}
            style={styles.dismiss}
          >
            <XIcon size={16} color={color("textSecondary")} />
          </PressableScale>
        ) : null}
      </View>

      {onAction ? (
        <View style={styles.actions}>
          <Button size="sm" variant="secondary" onPress={onAction}>
            {actionLabel ?? t("dietPlan.tryAgain")}
          </Button>
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: space.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  dismiss: {
    minWidth: minTouch / 2,
    minHeight: minTouch / 2,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingStart: 36 + space.md,
  },
});
