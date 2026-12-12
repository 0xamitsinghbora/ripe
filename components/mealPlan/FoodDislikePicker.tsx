import { memo, useDeferredValue, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { PlusIcon, XIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { useTranslation } from "@/lib/i18n";
import { allowedPlanFoods, dislikeCandidates, searchDislikes } from "@/lib/mealPlan/dislikeSearch";
import type { CulinaryPreference, DietaryPreference } from "@/lib/mealPlan/labels";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { dietForRegion } from "@/shared/plans";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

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
  dairy: ["none", "no_beef", "vegetarian", "eggetarian", "jain", "pescatarian", "halal", "kosher"],
  egg: ["none", "no_beef", "eggetarian", "pescatarian", "halal", "kosher"],
  fish: ["none", "no_beef", "pescatarian", "halal", "kosher"],
  meat: ["none", "no_beef", "halal", "kosher"],
};

/** "Masala Egg Bhurji" from "Masala Egg Bhurji (Spicy)": the name a person would say. */
export function shortFoodName(name: string): string {
  return name.replace(/\s*\(.*?\)/g, "").trim();
}

type Props = {
  diet: DietaryPreference;
  /** The plan's cuisine and the user's country: what the search offers. */
  culinary: CulinaryPreference;
  country?: string;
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
const FoodDislikePicker = memo(function FoodDislikePicker({ diet, culinary, country, planFoods, selected, onChange }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const isOn = (term: string) => selected.includes(term.toLowerCase());
  const toggle = (term: string) => {
    haptic.selection();
    const key = term.toLowerCase();
    onChange(isOn(key) ? selected.filter((s) => s !== key) : [...selected, key]);
  };

  const candidates = useMemo(
    () => dislikeCandidates(culinary, country, dietForRegion(diet, getUserLocaleInfo(country).isIndianRegion)),
    [culinary, country, diet],
  );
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

  // Only foods the diet now picked still allows (ISS-024).
  const regionDiet = dietForRegion(diet, getUserLocaleInfo(country).isIndianRegion);
  const fromPlan = useMemo(() => {
    const allowedFoods = allowedPlanFoods(planFoods, culinary, country, regionDiet);
    return [...new Map(allowedFoods.map((n) => [shortFoodName(n).toLowerCase(), shortFoodName(n)])).values()];
  }, [planFoods, culinary, country, regionDiet]);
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
          placeholder={t("planGen.dislikeSearchHint")}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="done"
          onSubmitEditing={() => {
            const first = results.at(0);
            if (first) pick(first);
            else if (canAddTyped) pick(typed);
          }}
          accessibilityLabel={t("planGen.dislikeSearch")}
          containerStyle={{ width: "100%" }}
        />
        {results.length > 0 || canAddTyped ? (
          <View style={styles.row}>
            {results.map((term) => (
              <Chip key={term} label={term} on={false} Icon={PlusIcon} onPress={() => { pick(term); }} />
            ))}
            {canAddTyped ? (
              <Chip
                label={t("planGen.dislikeAdd", { name: typed })}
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
              <Chip key={term} label={term} on Icon={XIcon} onPress={() => { toggle(term); }} />
            ))}
          </View>
        ) : null}
      </View>
      {fromPlan.length > 0 ? (
        <ChipGroup title={t("planGen.dislikeFromPlan")}>
          {fromPlan.map((name) => (
            <Chip key={name} label={name} on={isOn(name)} onPress={() => { toggle(name); }} />
          ))}
        </ChipGroup>
      ) : null}
      <ChipGroup title={t("planGen.dislikeCommon")}>
        {common.map((c) => (
          <Chip key={c.term} label={t(`dislike.${c.key}`)} on={isOn(c.term)} onPress={() => { toggle(c.term); }} />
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

const Chip = memo(function Chip({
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
    <PressableScale
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={[styles.chip, { backgroundColor: on ? color("text") : color("surface") }]}
    >
      {Icon ? <Icon size={16} color={fg} /> : null}
      <Text variant="subhead" style={{ color: fg }}>
        {label}
      </Text>
    </PressableScale>
  );
});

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
  // A full 48dp target: the old chips were ~36dp.
  chip: {
    minHeight: minTouch,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.full,
  },
});
