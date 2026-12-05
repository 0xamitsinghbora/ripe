import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ChevronDownIcon, ChevronUpIcon, SproutIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { DayNutrition } from "@/shared/plans/dayNutrition";
import {
  PLAN_NUTRIENT_KEYS,
  PLAN_NUTRIENTS,
  PREBIOTIC_MIN_G,
  type NutrientGroup,
  type NutrientInfo,
  type PlanNutrientKey,
} from "@/shared/plans/nutrients";

type Props = { nutrition: DayNutrition };

const GROUPS: NutrientGroup[] = ["carbs", "fiber", "vitamins", "minerals", "fats", "aminoAcids", "other"];

/** About 6 g of table salt to a level teaspoon; to the nearest quarter. */
const teaspoons = (grams: number) => Math.round((grams / 6) * 4) / 4;

/** The sugars counted one by one; what's left of total sugar shows as "other sugars". */
const SUGARS: PlanNutrientKey[] = ["sucrose", "glucose", "fructose", "lactose", "maltose", "galactose"];

/** Below this share of calories from measured foods, totals are flagged as partial. */
const FULL_COVERAGE = 0.9;

type Status = "under" | "in" | "over";

/** "2.5", "18", "1,240": enough digits to read, no more. */
function formatAmount(n: number): string {
  if (n >= 100) return Math.round(n).toLocaleString();
  if (n >= 10) return String(Math.round(n));
  return String(Math.round(n * 10) / 10);
}

/**
 * The day's nutrition beyond macros: fibre against its band, gut-friendly
 * foods, protein completeness, cooking salt and water, the day's tastes and
 * textures, then the nutrients it falls short of or goes over, what would
 * close those gaps (fortified staples, then supplements), and every tracked
 * nutrient against its target on demand.
 */
export default function DietPlanNutrition({ nutrition }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const [expanded, setExpanded] = useState(false);
  const { nutrients, targets, fiber, fiberBand, probiotics, prebiotics, aminoAcidScore, coverage, saltGrams, water, flavors, textures, gaps } =
    nutrition;

  const name = (key: string) =>
    t(`planNutrition.n.${key}`, undefined, key in PLAN_NUTRIENTS ? PLAN_NUTRIENTS[key as PlanNutrientKey].label : key);

  const statusOf = (key: PlanNutrientKey): Status | null => {
    const target = targets[key];
    if (!target) return null;
    if (target.min !== undefined && nutrients[key] < target.min) return "under";
    if (target.max !== undefined && nutrients[key] > target.max) return "over";
    return "in";
  };

  const { short, over } = useMemo(() => {
    const shortList: { key: PlanNutrientKey; percent: number }[] = [];
    const overList: PlanNutrientKey[] = [];
    for (const key of PLAN_NUTRIENT_KEYS) {
      const target = targets[key];
      if (!target) continue;
      if (target.min !== undefined && nutrients[key] < target.min) {
        shortList.push({ key, percent: Math.round((nutrients[key] / target.min) * 100) });
      } else if (target.max !== undefined && nutrients[key] > target.max) {
        overList.push(key);
      }
    }
    // Furthest from target first.
    shortList.sort((a, b) => a.percent - b.percent);
    return { short: shortList, over: overList };
  }, [nutrients, targets]);

  const prebioticGrams = nutrients.inulin + nutrients.gos;
  const otherSugars = Math.max(0, nutrients.sugar - SUGARS.reduce((sum, k) => sum + nutrients[k], 0));

  const fiberStatus: Status = fiber < fiberBand.min ? "under" : fiber > fiberBand.max ? "over" : "in";
  const toneOf = (status: Status | null) =>
    status === "in" ? color("success") : status === "over" ? color("danger") : color("textSecondary");

  const protein =
    aminoAcidScore === null
      ? null
      : aminoAcidScore.score >= 1
        ? t("planNutrition.complete")
        : t("planNutrition.lowIn", { name: name(aminoAcidScore.limiting) });

  return (
    <Surface style={styles.card}>
      <View style={styles.inline}>
        <SproutIcon size={18} strokeWidth={1.75} color={color("text")} />
        <View style={styles.flex}>
          <Text variant="headline">{t("planNutrition.title")}</Text>
          <Text variant="subhead" tone="textSecondary">
            {t("planNutrition.subtitle")}
          </Text>
        </View>
      </View>

      {coverage < FULL_COVERAGE ? (
        <Text variant="caption" tone="textSecondary">
          {t("planNutrition.partial")}
        </Text>
      ) : null}

      <View style={styles.stats}>
        <View style={[styles.stat, { backgroundColor: color("fill") }]}>
          <Text variant="caption" tone="textSecondary">
            {t("planNutrition.fiber")}
          </Text>
          <Text variant="headline" numeric style={{ color: toneOf(fiberStatus) }}>
            {formatAmount(fiber)} g
          </Text>
          <Text variant="caption" tone="textTertiary" numeric>
            {t("planNutrition.range", { min: Math.round(fiberBand.min), max: Math.round(fiberBand.max) })}
          </Text>
        </View>
        <View style={[styles.stat, { backgroundColor: color("fill") }]}>
          <Text variant="caption" tone="textSecondary">
            {t("planNutrition.gut")}
          </Text>
          <Text variant="headline" style={{ color: toneOf(probiotics.length > 0 ? "in" : null) }} numberOfLines={2}>
            {probiotics.length > 0 ? probiotics.join(", ") : t("planNutrition.noProbiotic")}
          </Text>
          <Text variant="caption" tone="textTertiary" numeric>
            {prebiotics.length > 0
              ? t("planNutrition.prebioticGrams", { grams: formatAmount(prebioticGrams), aim: PREBIOTIC_MIN_G })
              : t("planNutrition.probiotic")}
          </Text>
        </View>
        {protein ? (
          <View style={[styles.stat, { backgroundColor: color("fill") }]}>
            <Text variant="caption" tone="textSecondary">
              {t("planNutrition.proteinQuality")}
            </Text>
            <Text variant="headline" style={{ color: toneOf(aminoAcidScore && aminoAcidScore.score >= 1 ? "in" : null) }}>
              {protein}
            </Text>
            <Text variant="caption" tone="textTertiary" numeric>
              {t("planNutrition.score", { score: Math.round((aminoAcidScore?.score ?? 0) * 100) })}
            </Text>
          </View>
        ) : null}
        <View style={[styles.stat, { backgroundColor: color("fill") }]}>
          <Text variant="caption" tone="textSecondary">
            {t("planNutrition.salt")}
          </Text>
          <Text variant="headline" numeric>
            {t("planNutrition.saltUpTo", { grams: saltGrams })}
          </Text>
          <Text variant="caption" tone="textTertiary" numeric>
            {t("planNutrition.saltHint", { tsp: teaspoons(saltGrams) })}
          </Text>
        </View>
        <View style={[styles.stat, { backgroundColor: color("fill") }]}>
          <Text variant="caption" tone="textSecondary">
            {t("planNutrition.water")}
          </Text>
          <Text variant="headline" numeric>
            {t("planNutrition.drink", { litres: water.toDrink })}
          </Text>
          <Text variant="caption" tone="textTertiary" numeric>
            {t("planNutrition.waterHint", { food: water.fromFood, total: water.target })}
          </Text>
        </View>
      </View>

      {nutrients.caffeine > 0 ? (
        <Text variant="caption" tone="textSecondary">
          {t("planNutrition.caffeineNote", { mg: Math.round(nutrients.caffeine) })}
        </Text>
      ) : null}

      {flavors.length > 0 || textures.length > 0 ? (
        <View style={styles.block}>
          <Text variant="subhead">{t("planNutrition.tasteTexture")}</Text>
          <View style={styles.chips}>
            {flavors.map((f) => (
              <View key={`f-${f}`} style={[styles.chip, { backgroundColor: color("fill") }]}>
                <Text variant="caption">{t(`planNutrition.flavor.${f}`, undefined, f)}</Text>
              </View>
            ))}
            {textures.map((x) => (
              <View key={`t-${x}`} style={[styles.chip, { borderWidth: 1, borderColor: color("fill") }]}>
                <Text variant="caption" tone="textSecondary">
                  {t(`planNutrition.texture.${x}`, undefined, x)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {short.length > 0 ? (
        <View style={styles.block}>
          <Text variant="subhead">{t("planNutrition.shortOf")}</Text>
          <View style={styles.chips}>
            {short.map(({ key, percent }) => (
              <View key={key} style={[styles.chip, { backgroundColor: color("fill") }]}>
                <Text variant="caption">{name(key)}</Text>
                <Text variant="caption" tone="textSecondary" numeric>
                  {percent}%
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {over.length > 0 ? (
        <View style={styles.block}>
          <Text variant="subhead">{t("planNutrition.overLimit")}</Text>
          <View style={styles.chips}>
            {over.map((key) => (
              <View key={key} style={[styles.chip, { backgroundColor: color("fill") }]}>
                <Text variant="caption" style={{ color: color("danger") }}>
                  {name(key)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {short.length === 0 && over.length === 0 ? (
        <Text variant="subhead" style={{ color: color("success") }}>
          {t("planNutrition.allMet")}
        </Text>
      ) : null}

      {gaps.fortified.length > 0 || gaps.supplements.length > 0 ? (
        <View style={styles.block}>
          <Text variant="subhead">{t("planNutrition.closeGaps")}</Text>
          <Text variant="caption" tone="textSecondary">
            {t("planNutrition.foodFirst")}
          </Text>
          {gaps.fortified.map((step) => (
            <View key={step.staple} style={styles.gapRow}>
              <Text variant="subhead" style={styles.flex}>
                {t(`planNutrition.fortified.${step.staple}`)}
              </Text>
              <Text variant="caption" tone="textSecondary" style={styles.gapDetail}>
                {t("planNutrition.adds", { list: Object.keys(step.adds).map(name).join(", ") })}
              </Text>
            </View>
          ))}
          {gaps.supplements.map((step) => (
            <View key={step.key} style={styles.gapRow}>
              <Text variant="subhead" style={styles.flex}>
                {step.key === "omega3" ? t("planNutrition.omega3") : name(step.key)}
              </Text>
              <Text variant="caption" tone="textSecondary" numeric style={styles.gapDetail}>
                {step.askDoctor
                  ? t("planNutrition.shortByDoctor", { amount: `${formatAmount(step.amount)} ${step.unit}` })
                  : t("planNutrition.supplementBy", { amount: `${formatAmount(step.amount)} ${step.unit}` })}
              </Text>
            </View>
          ))}
          {gaps.supplements.length > 0 ? (
            <Text variant="caption" tone="textTertiary">
              {t("planNutrition.doctorNote")}
            </Text>
          ) : null}
        </View>
      ) : null}

      {expanded
        ? GROUPS.map((group) => (
            <View key={group} style={styles.block}>
              <Text variant="headline">{t(`planNutrition.group.${group}`)}</Text>
              {PLAN_NUTRIENT_KEYS.filter((k) => PLAN_NUTRIENTS[k].group === group).map((key) => {
                const target = targets[key];
                const status = statusOf(key);
                const goal = target?.min ?? target?.max;
                const ratio = goal ? Math.min(1, nutrients[key] / goal) : 0;
                const { unit, estimated }: NutrientInfo = PLAN_NUTRIENTS[key];
                return (
                  <View key={key} style={styles.row}>
                    <View style={styles.rowLabels}>
                      <Text variant="subhead" style={styles.flex}>
                        {name(key)}
                      </Text>
                      <Text variant="subhead" tone="textSecondary" numeric>
                        {estimated ? "≈ " : ""}
                        {formatAmount(nutrients[key])}
                        {goal !== undefined
                          ? ` / ${target?.max !== undefined && target.min === undefined ? "≤ " : ""}${formatAmount(goal)}`
                          : ""}{" "}
                        {unit}
                      </Text>
                    </View>
                    {goal !== undefined ? (
                      <View style={[styles.track, { backgroundColor: color("fill") }]}>
                        <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: toneOf(status) }]} />
                      </View>
                    ) : null}
                  </View>
                );
              })}
              {group === "carbs" && otherSugars >= 0.1 ? (
                <View style={styles.rowLabels}>
                  <Text variant="subhead" style={styles.flex}>
                    {t("planNutrition.otherSugars")}
                  </Text>
                  <Text variant="subhead" tone="textSecondary" numeric>
                    {formatAmount(otherSugars)} g
                  </Text>
                </View>
              ) : null}
              {group === "fiber" ? (
                <Text variant="caption" tone="textTertiary">
                  {t("planNutrition.estimatedNote")}
                </Text>
              ) : null}
            </View>
          ))
        : null}

      <PressableScale
        accessibilityRole="button"
        onPress={() => {
          setExpanded((e) => !e);
        }}
        style={styles.toggle}
      >
        <Text variant="subhead">{expanded ? t("planNutrition.showLess") : t("planNutrition.showAll")}</Text>
        {expanded ? (
          <ChevronUpIcon size={16} color={color("text")} />
        ) : (
          <ChevronDownIcon size={16} color={color("text")} />
        )}
      </PressableScale>

      <Text variant="caption" tone="textTertiary">
        {t("planNutrition.source")}
      </Text>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.lg,
  },
  inline: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
  },
  flex: {
    flex: 1,
  },
  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  stat: {
    flexGrow: 1,
    flexBasis: 96,
    gap: 2,
    padding: space.md,
    borderRadius: radius.md,
  },
  block: {
    gap: space.sm,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  row: {
    gap: space.xs,
  },
  rowLabels: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.sm,
  },
  track: {
    height: 4,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  fill: {
    height: 4,
    borderRadius: radius.full,
  },
  gapRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.sm,
  },
  gapDetail: {
    flexShrink: 1,
    textAlign: "right",
  },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingVertical: space.sm,
  },
});
