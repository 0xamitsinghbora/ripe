import { StyleSheet, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import MacroBar from "../ui/MacroBar";
import Stat from "../ui/Stat";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Macros = { protein: number; carbs: number; fat: number };

type Props = {
  calories: number;
  monthlyCost?: string;
  planMacros: Macros;
  targetMacros: Macros;
  tags: { label: string; icon: LucideIcon }[];
  notes?: string;
};

/** Plan hero: daily energy, macros vs target as bars, preference chips. */
export default function DietPlanSummary({ calories, monthlyCost, planMacros, targetMacros, tags, notes }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();

  return (
    <View style={styles.wrap}>
      <View style={styles.tags}>
        {tags.map(({ label, icon: Icon }) => (
          <View key={label} style={[styles.tag, { backgroundColor: color("surface") }]}>
            <Icon size={14} strokeWidth={1.75} color={color("textSecondary")} />
            <Text variant="caption" tone="textSecondary">
              {label}
            </Text>
          </View>
        ))}
      </View>

      <Surface style={styles.card}>
        <View style={styles.top}>
          <Stat value={calories} unit="kcal" label={t("dietPlan.dailyEnergy")} size="display" />
          {monthlyCost ? (
            <View style={[styles.cost, { backgroundColor: color("fill") }]}>
              <Text variant="caption" numeric>
                {monthlyCost}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.bars}>
          <MacroBar label={t("nutrition.protein")} value={planMacros.protein} target={targetMacros.protein} color={color("protein")} />
          <MacroBar label={t("nutrition.carbs")} value={planMacros.carbs} target={targetMacros.carbs} color={color("carbs")} />
          <MacroBar label={t("nutrition.fat")} value={planMacros.fat} target={targetMacros.fat} color={color("fat")} />
        </View>
        {notes ? (
          <Text variant="subhead" tone="textSecondary" style={[styles.notes, { borderColor: color("border") }]}>
            {notes}
          </Text>
        ) : null}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.md,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.full,
  },
  card: {
    gap: space.xl,
  },
  top: {
    flexDirection: "row",
    // At large font scales the cost pill drops below the calories.
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: space.md,
  },
  cost: {
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  bars: {
    gap: space.lg,
  },
  notes: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.lg,
  },
});
