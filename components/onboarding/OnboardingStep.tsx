import { space } from "@/lib/ui/tokens";
import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import Title from "../ui/Title";

type Props = {
  children: React.ReactNode;
  title: string;
  description?: string;
  /** Bound height to the viewport (when `scrollView` is false and a child scrolls). */
  fill?: boolean;
};

/** One question: the title, why it's asked, then the input. */
export default function OnboardingStep({ children, title, description, fill = false }: Props) {
  return (
    <View style={[styles.container, fill && styles.fill]}>
      <View style={styles.heading}>
        <Title size="question" accessibilityRole="header">
          {title}
        </Title>
        {description ? (
          <Text variant="callout" weight="500" tone="textSecondary">
            {description}
          </Text>
        ) : null}
      </View>
      <View style={[styles.content, fill && styles.fill]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: space.lg },
  fill: { flex: 1 },
  heading: { gap: space.sm },
  content: { flexGrow: 1 },
});
