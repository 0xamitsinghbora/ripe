import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import type { DietaryPreference } from "@/lib/mealPlan/labels";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** What a common pick needs the diet to allow, so vegetarians aren't offered "no chicken". */
type Needs = "dairy" | "egg" | "fish" | "meat";

/**
 * Foods people often don't want, as the words the plan engine matches
 * ("egg" leaves out boiled eggs and egg bhurji). Indian staples first.
 */
const COMMON: { term: string; key: string; needs?: Needs }[] = [
  { term: "paneer", key: "paneer", needs: "dairy" },
  { term: "soya", key: "soya" },
  { term: "tofu", key: "tofu" },
  { term: "egg", key: "eggs", needs: "egg" },
  { term: "chicken", key: "chicken", needs: "meat" },
  { term: "fish", key: "fish", needs: "fish" },
  { term: "curd", key: "curd", needs: "dairy" },
  { term: "rajma", key: "rajma" },
  { term: "chole", key: "chole" },
  { term: "sprouted", key: "sprouts" },
  { term: "oats", key: "oats" },
  { term: "brown rice", key: "brownRice" },
  { term: "lauki", key: "lauki" },
  { term: "sweet potato", key: "sweetPotato" },
  { term: "makhana", key: "makhana" },
];

const ALLOWS: Record<Needs, DietaryPreference[]> = {
  dairy: ["none", "vegetarian", "eggetarian", "jain", "pescatarian", "halal", "kosher"],
  egg: ["none", "eggetarian", "pescatarian", "halal", "kosher"],
  fish: ["none", "pescatarian", "halal", "kosher"],
  meat: ["none", "halal", "kosher"],
};

/** "Masala Egg Bhurji" from "Masala Egg Bhurji (Spicy)": the name a person would say. */
export function shortFoodName(name: string): string {
  return name.replace(/\s*\(.*?\)/g, "").trim();
}

type Props = {
  diet: DietaryPreference;
  /** Foods in the plan being replaced, offered first. */
  planFoods: string[];
  /** Lowercase terms the user doesn't want. */
  selected: string[];
  onChange: (selected: string[]) => void;
};

/**
 * Chips for foods to leave out of the plan: the current plan's foods (on a
 * regenerate), common picks for the diet, and anything saved before.
 */
export default function FoodDislikePicker({ diet, planFoods, selected, onChange }: Props) {
  const { t } = useTranslation();
  const isOn = (term: string) => selected.includes(term.toLowerCase());
  const toggle = (term: string) => {
    haptic.selection();
    const key = term.toLowerCase();
    onChange(isOn(key) ? selected.filter((s) => s !== key) : [...selected, key]);
  };

  const fromPlan = [...new Map(planFoods.map((n) => [shortFoodName(n).toLowerCase(), shortFoodName(n)])).values()];
  const common = COMMON.filter((c) => !c.needs || ALLOWS[c.needs].includes(diet));
  const shown = new Set([...fromPlan.map((n) => n.toLowerCase()), ...common.map((c) => c.term)]);
  // Saved earlier but in neither list (typed in, or from an older plan).
  const saved = selected.filter((s) => !shown.has(s));

  return (
    <View style={styles.wrap}>
      {fromPlan.length > 0 ? (
        <ChipGroup title={t("planGen.dislikeFromPlan")}>
          {fromPlan.map((name) => (
            <Chip key={name} label={name} on={isOn(name)} onPress={() => toggle(name)} />
          ))}
        </ChipGroup>
      ) : null}
      <ChipGroup title={t("planGen.dislikeCommon")}>
        {common.map((c) => (
          <Chip key={c.term} label={t(`dislike.${c.key}`)} on={isOn(c.term)} onPress={() => toggle(c.term)} />
        ))}
        {saved.map((term) => (
          <Chip key={term} label={term} on onPress={() => toggle(term)} />
        ))}
      </ChipGroup>
    </View>
  );
}

function ChipGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="headline">{title}</Text>
      <View style={styles.row}>{children}</View>
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { color } = useColors();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={[styles.chip, { backgroundColor: on ? color("text") : color("surface") }]}
    >
      <Text variant="subhead" style={{ color: on ? color("bg") : color("text") }}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.xl,
  },
  group: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.full,
  },
});
