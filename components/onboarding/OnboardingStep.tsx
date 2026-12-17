import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { space } from "@/lib/ui/tokens";

type Props = {
  children: React.ReactNode;
  title: string;
  description?: string;
  /**
   * Sit the input low on the screen, just above the bottom button, where the
   * thumb reaches; the question stays at the top. For lists of options.
   */
  inputLow?: boolean;
  /** Bound height to the viewport (when `scrollView` is false and a child scrolls). */
  fill?: boolean;
};

/** One onboarding question: big title, grey subtitle, then the input. */
export default function OnboardingStep({
  children,
  title,
  description,
  inputLow = false,
  fill = false,
}: Props) {
  return (
    <View style={[styles.container, fill && styles.fill]}>
      <View style={styles.heading}>
        <Text variant="title1">{title}</Text>
        {description ? (
          <Text variant="body" tone="textSecondary">
            {description}
          </Text>
        ) : null}
      </View>
      <View style={[styles.content, fill && styles.fill, inputLow && styles.low]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    gap: space.md,
  },
  fill: {
    flex: 1,
  },
  heading: {
    gap: space.sm,
  },
  content: {
    flexGrow: 1,
  },
  low: {
    justifyContent: "flex-end",
  },
});
