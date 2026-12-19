import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";

type SummaryRow = {
  title: string;
  value: string;
};

type Props = {
  title: string;
  description: string;
  rows: SummaryRow[];
  ctaLabel: string;
  onGenerate: () => void;
};

/** Empty plan card shared by Diet and Workout: profile summary rows + primary generate CTA. */
export default function PlanEmptySummary({
  title,
  description,
  rows,
  ctaLabel,
  onGenerate,
}: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <Text variant="title2">{title}</Text>
        <Text variant="body" tone="textSecondary">
          {description}
        </Text>
      </View>

      <ListSection title="Based on your profile">
        {rows.map((row) => (
          <ListRow key={row.title} title={row.title} value={row.value} />
        ))}
      </ListSection>

      <Button onPress={onGenerate}>{ctaLabel}</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space["2xl"],
  },
  hero: {
    gap: space.sm,
  },
});
