import { CupSodaIcon, PackageIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import MacroLine from "@/components/nutrition/MacroLine";
import IconTile from "@/components/ui/IconTile";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import type { PortionChoice } from "@/lib/product/portions";
import { space } from "@/lib/ui/tokens";
import type { ProductFacts } from "@/shared/nutrition/productVerdict";
import { formatInteger } from "@/shared/math";

type Props = {
  facts: ProductFacts;
  choices: PortionChoice[];
  selected: PortionChoice;
  onSelect: (choice: PortionChoice) => void;
  customText: string;
  onCustomText: (text: string) => void;
  grams: number;
  /** Set while a label has no name: what to call it. */
  nameInput?: { value: string; onChange: (text: string) => void };
};

/** What was found, how much of it, and what that comes to. */
export default function ProductPortion({
  facts,
  choices,
  selected,
  onSelect,
  customText,
  onCustomText,
  grams,
  nameInput,
}: Props) {
  const { per100g, liquid = false } = facts;
  const share = grams / 100;
  return (
    <Surface padding="lg" style={styles.card}>
      <View style={styles.top}>
        <IconTile family="carbs" icon={liquid ? CupSodaIcon : PackageIcon} size={52} />
        <View style={styles.grow}>
          <Text variant="caption" tone="textSecondary">
            {nameInput ? "Read from the label" : `Found · packaged ${liquid ? "drink" : "food"}`}
          </Text>
          <Text variant="title2" numberOfLines={3}>
            {nameInput ? "What is it?" : facts.name}
          </Text>
        </View>
      </View>
      {nameInput ? (
        <TextInput
          label="Name"
          placeholder="e.g. chocolate protein bar"
          value={nameInput.value}
          onChangeText={nameInput.onChange}
        />
      ) : null}
      <SegmentedControl
        options={choices.map((c) => c.label)}
        selectedOption={selected.label}
        onChange={(label) => {
          const choice = choices.find((c) => c.label === label);
          if (choice) onSelect(choice);
        }}
      />
      {selected.key === "custom" ? (
        <TextInput
          autoFocus
          label="Amount"
          suffix={liquid ? "ml" : "g"}
          value={customText}
          onChangeText={onCustomText}
          keyboardType="decimal-pad"
          maxLength={5}
        />
      ) : null}
      <View style={styles.totals}>
        <Text variant="title1" weight="800" numeric>
          {`${formatInteger(per100g.kcal * share)} kcal`}
        </Text>
        <MacroLine macros={{ protein: per100g.protein * share, carbs: per100g.carbs * share, fat: per100g.fat * share }} />
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.lg },
  top: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1, minWidth: 0 },
  totals: { gap: space.xs },
});
