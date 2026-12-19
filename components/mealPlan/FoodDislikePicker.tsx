import { memo, useDeferredValue, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { PlusIcon, XIcon } from "lucide-react-native";
import Chip from "@/components/ui/Chip";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { allowedPlanFoods, dislikeCandidates, searchDislikes } from "@/lib/mealPlan/dislikeSearch";
import type { DietaryPreference } from "@/shared/plans";
import { space } from "@/lib/ui/tokens";
import { haptic } from "@/lib/ui/haptics";
import useColors from "@/lib/ui/useColors";

const COMMON_LABELS: Record<string, string> = {
  paneer: "Paneer",
  soya: "Soya chunks",
  tofu: "Tofu",
  eggs: "Eggs",
  chicken: "Chicken",
  fish: "Fish",
  curd: "Curd (dahi)",
  rajma: "Rajma",
  chole: "Chole",
  sprouts: "Sprouts",
  oats: "Oats",
  brownRice: "Brown rice",
  lauki: "Lauki",
  sweetPotato: "Sweet potato",
  makhana: "Makhana",
  karela: "Karela (bitter gourd)",
  baingan: "Baingan (brinjal)",
  bhindi: "Bhindi (okra)",
  mushroom: "Mushroom",
  methi: "Methi",
};

/** What a common pick needs the diet to allow, so vegetarians aren't offered "no chicken". */
type Needs = "dairy" | "egg" | "fish" | "meat";

/**
 * Foods people often don't want, as the words the plan engine matches
 * ("egg" leaves out boiled eggs and egg bhurji). Indian staples first.
 */
const COMMON: { term: string; key: string; needs?: Needs; notFor?: DietaryPreference[] }[] = [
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
  // Jains already eat no root vegetables, mushrooms or (traditionally) brinjal.
  { term: "sweet potato", key: "sweetPotato", notFor: ["jain"] },
  { term: "makhana", key: "makhana" },
  // Vegetables many Indians won't eat, so nobody has to type them.
  { term: "karela", key: "karela" },
  { term: "baingan", key: "baingan", notFor: ["jain"] },
  { term: "bhindi", key: "bhindi" },
  { term: "mushroom", key: "mushroom", notFor: ["jain"] },
  { term: "methi", key: "methi" },
];

const ALLOWS: Record<Needs, DietaryPreference[]> = {
  dairy: ["none", "vegetarian", "eggetarian", "jain"],
  egg: ["none", "eggetarian"],
  fish: ["none"],
  meat: ["none"],
};

/** "Masala Egg Bhurji" from "Masala Egg Bhurji (Spicy)": the name a person would say. */
function shortFoodName(name: string): string {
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
 * Foods to leave out of the plan: a search over the foods the plan could
 * use, then chips for the current plan's foods (on a regenerate) and common
 * picks for the diet.
 */
const FoodDislikePicker = memo(function FoodDislikePicker({ diet, planFoods, selected, onChange }: Props) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const isOn = (term: string) => selected.includes(term.toLowerCase());
  const toggle = (term: string) => {
    haptic.selection();
    const key = term.toLowerCase();
    onChange(isOn(key) ? selected.filter((s) => s !== key) : [...selected, key]);
  };

  const candidates = useMemo(() => dislikeCandidates(diet), [diet]);
  const typed = deferredQuery.trim();
  const results = useMemo(
    () => searchDislikes(typed, candidates).filter((term) => !selected.includes(term.toLowerCase())),
    [candidates, selected, typed],
  );
  // Something the list doesn't have ("bread") can still be added as typed.
  const canAddTyped =
    typed.length >= 2 && !isOn(typed) && !results.some((r) => r.toLowerCase() === typed.toLowerCase());
  const pick = (term: string) => {
    if (!isOn(term)) toggle(term);
    setQuery("");
  };

  // Only foods the diet now picked still allows.
  const fromPlan = useMemo(() => {
    const allowedFoods = allowedPlanFoods(planFoods, diet);
    return [...new Map(allowedFoods.map((n) => [shortFoodName(n).toLowerCase(), shortFoodName(n)])).values()];
  }, [planFoods, diet]);
  const common = useMemo(
    () => COMMON.filter((c) => (!c.needs || ALLOWS[c.needs].includes(diet)) && !c.notFor?.includes(diet)),
    [diet],
  );
  const searched = useMemo(() => {
    const shown = new Set([...fromPlan.map((n) => n.toLowerCase()), ...common.map((c) => c.term)]);
    // Picked by search (or saved earlier), and in neither list below.
    return selected.filter((s) => !shown.has(s));
  }, [fromPlan, common, selected]);

  return (
    <View style={styles.wrap}>
      <View style={styles.group}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search foods, e.g. roti, chilla, bread"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="done"
          onSubmitEditing={() => {
            const first = results.at(0);
            if (first) pick(first);
            else if (canAddTyped) pick(typed);
          }}
          accessibilityLabel="Search foods to leave out"
          containerStyle={{ width: "100%" }}
        />
        {results.length > 0 || canAddTyped ? (
          <View style={styles.row}>
            {results.map((term) => (
              <DislikeChip key={term} label={term} on={false} Icon={PlusIcon} onPress={() => { pick(term); }} />
            ))}
            {canAddTyped ? (
              <DislikeChip
                label={`Add "${typed}"`}
                on={false}
                Icon={PlusIcon}
                onPress={() => { pick(typed); }}
              />
            ) : null}
          </View>
        ) : null}
        {searched.length > 0 ? (
          <View style={styles.row}>
            {searched.map((term) => (
              <DislikeChip key={term} label={term} on Icon={XIcon} onPress={() => { toggle(term); }} />
            ))}
          </View>
        ) : null}
      </View>
      {fromPlan.length > 0 ? (
        <ChipGroup title="From your last plan">
          {fromPlan.map((name) => (
            <DislikeChip key={name} label={name} on={isOn(name)} onPress={() => { toggle(name); }} />
          ))}
        </ChipGroup>
      ) : null}
      <ChipGroup title="Common picks">
        {common.map((c) => (
          <DislikeChip
            key={c.term}
            label={COMMON_LABELS[c.key] ?? c.key}
            on={isOn(c.term)}
            onPress={() => { toggle(c.term); }}
          />
        ))}
      </ChipGroup>
    </View>
  );
});

export default FoodDislikePicker;

const ChipGroup = memo(function ChipGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="headline">{title}</Text>
      <View style={styles.row}>{children}</View>
    </View>
  );
});

const DislikeChip = memo(function DislikeChip({
  label,
  on,
  onPress,
  Icon,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  /** Plus on a search result, a cross on a searched pick. */
  Icon?: typeof PlusIcon;
}) {
  const { color } = useColors();
  const fg = on ? color("bg") : color("text");
  return (
    <Chip
      label={label}
      selected={on}
      unselectedTone="surface"
      weight="400"
      onPress={onPress}
      icon={Icon ? <Icon size={16} color={fg} /> : undefined}
    />
  );
});

const styles = StyleSheet.create({
  wrap: {
    gap: space["2xl"],
  },
  group: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
});
