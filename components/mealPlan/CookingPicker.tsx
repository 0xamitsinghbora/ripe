import { StyleSheet, View } from "react-native";
import { MEAL_COOK_LABELS, MEAL_TYPE_LABELS } from "@/components/mealPlan/planOptions";
import Chip from "@/components/ui/Chip";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  COOKED_MEALS,
  COOKING_MINUTES,
  MEAL_COOKS,
  type CookingMinutes,
  type MealCook,
  type ProfileData,
} from "@/shared/domain";

export type CookingSettings = {
  cookingMinutes: NonNullable<ProfileData["cookingMinutes"]>;
  mealCooks: NonNullable<ProfileData["mealCooks"]>;
  leftovers: boolean;
};

type Props = {
  value: CookingSettings;
  onChange: (value: CookingSettings) => void;
  /** Leftovers need a fridge: the switch shows only with one. */
  hasFridge: boolean;
};

type CookedMeal = (typeof COOKED_MEALS)[number];

/**
 * The plan's time and cooking step: minutes for
 * one meal on weekdays and weekends, who makes each meal, and whether
 * dinner is cooked once for the next day's lunch too.
 */
export default function CookingPicker({ value, onChange, hasFridge }: Props) {
  const { color } = useColors();

  const setMinutes = (key: "weekday" | "weekend", minutes: CookingMinutes | undefined) => {
    // Unset is "any time": the key goes when the profile is saved as JSON.
    onChange({ ...value, cookingMinutes: { ...value.cookingMinutes, [key]: minutes } });
  };
  const setCook = (meal: CookedMeal, cook: MealCook) => {
    // "self" is the default, so it isn't stored.
    onChange({ ...value, mealCooks: { ...value.mealCooks, [meal]: cook === "self" ? undefined : cook } });
  };
  // Leftovers come from a dinner made at home and go into a lunch made (or packed) at home.
  const lunchAtHome = !isBought(value.mealCooks.lunch) && !isBought(value.mealCooks.dinner);

  return (
    <View style={styles.wrap}>
      {(["weekday", "weekend"] as const).map((key) => (
        <View key={key} style={styles.group}>
          <Text variant="subhead" weight="600" tone="textSecondary">
            {key === "weekday" ? "Weekdays: time to make one meal" : "Weekends: time to make one meal"}
          </Text>
          <Chips
            options={[...COOKING_MINUTES.map((m) => ({ key: String(m), label: `${m} min` })), { key: "any", label: "No limit" }]}
            selected={String(value.cookingMinutes[key] ?? "any")}
            onSelect={(k) => {
              setMinutes(key, k === "any" ? undefined : (Number(k) as CookingMinutes));
            }}
          />
        </View>
      ))}

      <View style={styles.group}>
        <Text variant="subhead" weight="600" tone="textSecondary">
          Who makes each meal?
        </Text>
        {COOKED_MEALS.map((meal) => (
          <View key={meal} style={styles.mealRow}>
            <Text variant="caption" tone="textTertiary">
              {MEAL_TYPE_LABELS[meal]}
            </Text>
            <Chips
              options={MEAL_COOKS.map((cook) => ({ key: cook, label: MEAL_COOK_LABELS[cook] }))}
              selected={value.mealCooks[meal] ?? "self"}
              onSelect={(cook) => {
                setCook(meal, cook as MealCook);
              }}
            />
          </View>
        ))}
      </View>

      {hasFridge && lunchAtHome ? (
        <View style={[styles.switchRow, { borderColor: color("border") }]}>
          <View style={styles.flex}>
            <Text variant="headline">Cook once, eat twice</Text>
            <Text variant="caption" tone="textSecondary">
              Tonight’s dal or sabzi, cooked extra, becomes tomorrow’s lunch box.
            </Text>
          </View>
          <Switch
            value={value.leftovers}
            onValueChange={(on) => {
              onChange({ ...value, leftovers: on });
            }}
            accessibilityLabel="Cook once, eat twice"
          />
        </View>
      ) : null}
    </View>
  );
}

const isBought = (cook: MealCook | undefined) => cook === "mess" || cook === "tiffin";

/** Single-choice chips, styled like the appliance chips. */
function Chips({ options, selected, onSelect }: { options: { key: string; label: string }[]; selected: string; onSelect: (key: string) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((option) => (
        <Chip
          key={option.key}
          label={option.label}
          selected={option.key === selected}
          accessibilityRole="radio"
          onPress={() => {
            onSelect(option.key);
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space["2xl"],
    paddingBottom: space["2xl"],
  },
  group: {
    gap: space.sm,
  },
  mealRow: {
    gap: space.xs,
    marginBottom: space.xs,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  flex: {
    flex: 1,
  },
});
