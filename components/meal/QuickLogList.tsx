import { StyleSheet, View } from "react-native";
import { CopyPlusIcon, PlusIcon, StarIcon, XIcon, type LucideIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useFavouriteFoods, useFrequentFoods, useYesterdayMeals } from "@/lib/db/hooks";
import { removeFavouriteFood } from "@/lib/db/repositories/foodShortcutsRepository";
import type { Macros, MealItemInput } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  onCopyMeal: (mealId: string) => void;
  onLogFood: (item: MealItemInput, method: "favourite" | "frequent") => void;
  disabled?: boolean;
};

function itemMacros(item: MealItemInput): Macros {
  const f = item.grams / 100;
  const m = item.macrosPer100g;
  return { calories: m.calories * f, protein: m.protein * f, carbs: m.carbs * f, fat: m.fat * f };
}

function macroLine(m: Macros | undefined): string {
  if (!m) return "";
  return `${Math.round(m.calories)} kcal · ${Math.round(m.protein)}g P · ${Math.round(m.carbs)}g C · ${Math.round(m.fat)}g F`;
}

function Row({
  Icon,
  title,
  subtitle,
  detail,
  onPress,
  onRemove,
  removeLabel,
  disabled,
  label,
}: {
  Icon: LucideIcon;
  title: string;
  subtitle: string;
  detail?: string;
  onPress: () => void;
  onRemove?: () => void;
  removeLabel?: string;
  disabled?: boolean;
  label: string;
}) {
  const { color } = useColors();
  return (
    <Surface padding="none" style={styles.row}>
      <PressableScale
        style={styles.main}
        disabled={disabled}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <View style={[styles.add, { backgroundColor: color("fill") }]}>
          <Icon size={18} strokeWidth={2.25} color={color("text")} />
        </View>
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="textSecondary" numeric>
            {subtitle}
          </Text>
          {detail ? (
            <Text variant="caption" tone="textTertiary" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {onRemove ? (
        <PressableScale hitSlop={8} style={styles.remove} onPress={onRemove} accessibilityLabel={removeLabel}>
          <XIcon size={18} strokeWidth={1.75} color={color("textTertiary")} />
        </PressableScale>
      ) : null}
    </Surface>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="subhead" tone="textSecondary" style={styles.sectionTitle}>
        {title}
      </Text>
      <View style={styles.list}>{children}</View>
    </View>
  );
}

/**
 * One-tap ways to log what the user already eats: yesterday's meals, starred
 * foods and foods they log often. Sections with nothing in them are hidden.
 */
export default function QuickLogList({ onCopyMeal, onLogFood, disabled }: Props) {
  const { t } = useTranslation();
  const yesterday = useYesterdayMeals();
  const favourites = useFavouriteFoods();
  const favouriteIds = new Set(favourites.map((f) => f.id));
  // A starred food already has its own row.
  const frequent = useFrequentFoods(10).filter((f) => !favouriteIds.has(f.id)).slice(0, 6);

  return (
    <>
      {yesterday.length > 0 && (
        <Section title={t("quickLog.yesterday")}>
          {yesterday.map((meal) => (
            <Row
              key={meal.id}
              Icon={CopyPlusIcon}
              title={meal.name ?? t("quickLog.meal")}
              subtitle={macroLine(meal.totalMacros)}
              detail={meal.mealType ? mealTypeLabel(meal.mealType) : undefined}
              label={t("quickLog.copy", { name: meal.name ?? t("quickLog.meal") })}
              disabled={disabled}
              onPress={() => {
                onCopyMeal(meal.id);
              }}
            />
          ))}
        </Section>
      )}

      {favourites.length > 0 && (
        <Section title={t("favourites.title")}>
          {favourites.map((food) => (
            <Row
              key={food.id}
              Icon={StarIcon}
              title={food.item.name.en}
              subtitle={macroLine(itemMacros(food.item))}
              detail={formatAmount(food.item.name.en, food.item.grams, t)}
              label={t("quickLog.logFood", { name: food.item.name.en })}
              disabled={disabled}
              onPress={() => {
                onLogFood(food.item, "favourite");
              }}
              onRemove={() => {
                removeFavouriteFood(food.id);
              }}
              removeLabel={t("favourites.remove")}
            />
          ))}
        </Section>
      )}

      {frequent.length > 0 && (
        <Section title={t("quickLog.frequent")}>
          {frequent.map((food) => (
            <Row
              key={food.id}
              Icon={PlusIcon}
              title={food.item.name.en}
              subtitle={macroLine(itemMacros(food.item))}
              detail={t("quickLog.timesLogged", { count: food.timesLogged, amount: formatAmount(food.item.name.en, food.item.grams, t) })}
              label={t("quickLog.logFood", { name: food.item.name.en })}
              disabled={disabled}
              onPress={() => {
                onLogFood(food.item, "frequent");
              }}
            />
          ))}
        </Section>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: space.md,
  },
  sectionTitle: {
    fontWeight: "600",
    marginBottom: space.xs,
  },
  list: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  main: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
  },
  add: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  remove: {
    padding: space.md,
  },
  flex: {
    flex: 1,
  },
});
