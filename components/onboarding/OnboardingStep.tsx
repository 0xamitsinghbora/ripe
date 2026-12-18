import type { ColorName } from "@/lib/ui/getColor";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import Title from "../ui/Title";

type Props = {
  children: React.ReactNode;
  title: string;
  description?: string;
  /** Optional substring inside `title` to render as an editorial highlighted pill. */
  highlight?: string;
  /** Semantic tone for `highlight` pill (defaults to `"accent"`). */
  highlightTone?: ColorName;
  /** Optional small overline pill above `title`. */
  eyebrow?: string;
  /** Semantic tone for `eyebrow` pill (defaults to `"accent"`). */
  eyebrowTone?: ColorName;
  /**
   * Sit the input low on the screen, just above the bottom button, where the
   * thumb reaches; the question stays at the top. For lists of options.
   */
  inputLow?: boolean;
  /** Bound height to the viewport (when `scrollView` is false and a child scrolls). */
  fill?: boolean;
};

/** One onboarding question: editorial serif headline, subtitle, then the input. */
export default function OnboardingStep({
  children,
  title,
  description,
  highlight,
  highlightTone = "accent",
  eyebrow,
  eyebrowTone = "accent",
  inputLow = false,
  fill = false,
}: Props) {
  const { color } = useColors();

  return (
    <View style={[styles.container, fill && styles.fill]}>
      <View style={styles.heading}>
        {eyebrow ? (
          <View
            style={[
              styles.eyebrowPill,
              continuousCurve,
              { backgroundColor: color(eyebrowTone, 0.16) },
            ]}
          >
            <Text variant="overline" color={color(eyebrowTone)}>
              {eyebrow}
            </Text>
          </View>
        ) : null}
        <Title variant="title1" highlight={highlight} highlightTone={highlightTone}>
          {title}
        </Title>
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
  eyebrowPill: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  content: {
    flexGrow: 1,
  },
  low: {
    justifyContent: "flex-end",
  },
});
