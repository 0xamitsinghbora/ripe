import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** Every step, to read through before starting. */
export function RecipeSteps({ steps }: { steps: string[] }) {
  const { color } = useColors();
  return (
    <TextSection title="Steps">
      {steps.map((step, index) => (
        <View key={index} style={styles.step}>
          <View style={[styles.number, { backgroundColor: color("fill") }]}>
            <Text variant="subhead" weight="700" numeric>
              {index + 1}
            </Text>
          </View>
          <Text variant="callout" weight="500" style={styles.text}>
            {step}
          </Text>
        </View>
      ))}
    </TextSection>
  );
}

/** Short tips, one under another. */
export function RecipeTips({ title = "Tips", tips }: { title?: string; tips: string[] }) {
  if (tips.length === 0) return null;
  return (
    <TextSection title={title}>
      {tips.map((tip) => (
        <Text key={tip} variant="subhead" weight="500" tone="textSecondary">
          {tip}
        </Text>
      ))}
    </TextSection>
  );
}

function TextSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="textSecondary" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Surface style={styles.card}>{children}</Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  title: { paddingHorizontal: space.xs },
  card: { gap: space.lg },
  step: { flexDirection: "row", gap: space.md },
  number: { width: 28, height: 28, borderRadius: radius.full, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  text: { flex: 1, minWidth: 0, paddingTop: 2 },
});
