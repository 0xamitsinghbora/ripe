import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  COOKED_MEALS,
  COOKING_MINUTES,
  MEAL_COOKS,
  type CookedMeal,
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

/**
 * The plan's time and cooking step (ISS-070, ISS-071, ISS-072): minutes for
 * one meal on weekdays and weekends, who makes each meal, and whether
 * dinner is cooked once for the next day's lunch too.
 */
export default function CookingPicker({ value, onChange, hasFridge }: Props) {
  const { t } = useTranslation();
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
            {t(key === "weekday" ? "planGen.weekdayMinutes" : "planGen.weekendMinutes")}
          </Text>
          <Chips
            options={[...COOKING_MINUTES.map((m) => ({ key: String(m), label: t("planGen.minutesOption", { count: m }) })), { key: "any", label: t("planGen.minutesAny") }]}
            selected={String(value.cookingMinutes[key] ?? "any")}
            onSelect={(k) => {
              setMinutes(key, k === "any" ? undefined : (Number(k) as CookingMinutes));
            }}
          />
        </View>
      ))}

      <View style={styles.group}>
        <Text variant="subhead" weight="600" tone="textSecondary">
          {t("planGen.whoCooks")}
        </Text>
        {COOKED_MEALS.map((meal) => (
          <View key={meal} style={styles.mealRow}>
            <Text variant="caption" tone="textTertiary">
              {t(`mealType.${meal}`)}
            </Text>
            <Chips
              options={MEAL_COOKS.map((cook) => ({ key: cook, label: t(`mealCook.${cook}`) }))}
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
            <Text variant="headline">{t("planGen.leftovers")}</Text>
            <Text variant="caption" tone="textSecondary">
              {t("planGen.leftoversHint")}
            </Text>
          </View>
          <Switch
            value={value.leftovers}
            onValueChange={(on) => {
              onChange({ ...value, leftovers: on });
            }}
            accessibilityLabel={t("planGen.leftovers")}
          />
        </View>
      ) : null}
    </View>
  );
}

const isBought = (cook: MealCook | undefined) => cook === "mess" || cook === "tiffin";

/** Single-choice chips, styled like the appliance chips. */
function Chips({ options, selected, onSelect }: { options: { key: string; label: string }[]; selected: string; onSelect: (key: string) => void }) {
  const { color } = useColors();
  return (
    <View style={styles.chips}>
      {options.map((option) => {
        const isOn = option.key === selected;
        return (
          <PressableScale
            key={option.key}
            onPress={() => {
              haptic.selection();
              onSelect(option.key);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: isOn }}
            style={[
              styles.chip,
              isOn
                ? { backgroundColor: color("text"), borderColor: color("text") }
                : { backgroundColor: color("surface"), borderColor: color("border") },
            ]}
          >
            <Text variant="subhead" style={[styles.chipText, { color: isOn ? color("bg") : color("text") }]}>
              {option.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.xl,
    paddingBottom: space.xl,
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
  chip: {
    minHeight: minTouch,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontWeight: "600",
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
