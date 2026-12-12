import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import { listLayout } from "@/lib/ui/motion";
import { duration, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { DayNutrition } from "@/shared/plans/dayNutrition";
import {
  PLAN_NUTRIENT_KEYS,
  PLAN_NUTRIENTS,
  type NutrientGroup,
  type NutrientInfo,
  type PlanNutrientKey,
} from "@/shared/plans/nutrients";

const expandEntering = FadeIn.duration(duration.fast).reduceMotion(ReduceMotion.System);
const expandExiting = FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.System);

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
  const {
    nutrients,
    targets,
    fiber,
    fiberBand,
    prebioticTarget,
    probiotics,
    prebiotics,
    aminoAcidScore,
    coverage,
    saltGrams,
    water,
    flavors,
    textures,
    gaps,
  } = nutrition;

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
        shortList.push({
          key,
          percent: Math.round((nutrients[key] / target.min) * 100),
        });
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

  const facts: { label: string; value: string; hint: string; tone?: string }[] = [
    {
      label: t("planNutrition.fiber"),
      value: `${formatAmount(fiber)} g`,
      hint: t("planNutrition.range", {
        min: Math.round(fiberBand.min),
        max: Math.round(fiberBand.max),
      }),
      tone: fiberStatus === "in" ? undefined : toneOf(fiberStatus),
    },
    {
      label: t("planNutrition.gut"),
      value: probiotics.length > 0 ? probiotics.join(", ") : t("planNutrition.noProbiotic"),
      hint:
        prebiotics.length > 0
          ? t("planNutrition.prebioticGrams", {
              grams: formatAmount(prebioticGrams),
              aim: prebioticTarget,
            })
          : t("planNutrition.probiotic"),
    },
    ...(protein
      ? [
          {
            label: t("planNutrition.proteinQuality"),
            value: protein,
            hint: t("planNutrition.score", {
              score: Math.round((aminoAcidScore?.score ?? 0) * 100),
            }),
          },
        ]
      : []),
    {
      label: t("planNutrition.salt"),
      value: t("planNutrition.saltUpTo", { grams: saltGrams }),
      hint: t("planNutrition.saltHint", { tsp: teaspoons(saltGrams) }),
    },
    {
      label: t("planNutrition.water"),
      value: t("planNutrition.drink", { litres: water.toDrink }),
      hint: t("planNutrition.waterHint", {
        food: water.fromFood,
        total: water.target,
      }),
    },
  ];

  const tastes = [
    ...flavors.map((f) => t(`planNutrition.flavor.${f}`, undefined, f)),
    ...textures.map((x) => t(`planNutrition.texture.${x}`, undefined, x).toLowerCase()),
  ];

  return (
    <View style={styles.section}>
      {/* The screen header carries the title. */}
      <Text variant="subhead" tone="textSecondary" style={styles.header}>
        {coverage < FULL_COVERAGE ? t("planNutrition.partial") : t("planNutrition.subtitle")}
      </Text>

      <Surface style={styles.card}>
        <View>
          {facts.map((fact, i) => (
            <View
              key={fact.label}
              style={[
                styles.fact,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: color("border"),
                },
              ]}
            >
              <View style={styles.flex}>
                <Text variant="body">{fact.label}</Text>
                <Text variant="caption" tone="textTertiary" numeric>
                  {fact.hint}
                </Text>
              </View>
              <Text
                variant="body"
                numeric
                numberOfLines={2}
                style={[styles.factValue, fact.tone ? { color: fact.tone } : null]}
              >
                {fact.value}
              </Text>
            </View>
          ))}
        </View>

        {nutrients.caffeine > 0 ? (
          <Text variant="caption" tone="textSecondary">
            {t("planNutrition.caffeineNote", {
              mg: Math.round(nutrients.caffeine),
            })}
          </Text>
        ) : null}

        {tastes.length > 0 ? (
          <View style={styles.block}>
            <Text variant="subhead" tone="textSecondary">
              {t("planNutrition.tasteTexture")}
            </Text>
            <Text variant="body">{tastes.join(", ")}</Text>
          </View>
        ) : null}

        {short.length > 0 ? (
          <View style={styles.block}>
            <Text variant="subhead" tone="textSecondary">
              {t("planNutrition.shortOf")}
            </Text>
            <Text variant="body">
              {short.map(({ key, percent }, i) => (
                <Text key={key} variant="body">
                  {i > 0 ? ", " : ""}
                  {name(key)}{" "}
                  <Text variant="body" tone="textTertiary" numeric>
                    {percent}%
                  </Text>
                </Text>
              ))}
            </Text>
          </View>
        ) : null}

        {over.length > 0 ? (
          <View style={styles.block}>
            <Text variant="subhead" tone="textSecondary">
              {t("planNutrition.overLimit")}
            </Text>
            <Text variant="body" style={{ color: color("danger") }}>
              {over.map(name).join(", ")}
            </Text>
          </View>
        ) : null}

        {short.length === 0 && over.length === 0 ? (
          <Text variant="body" style={{ color: color("success") }}>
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
                  {t("planNutrition.adds", {
                    list: Object.keys(step.adds).map(name).join(", "),
                  })}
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
                    ? t("planNutrition.shortByDoctor", {
                        amount: `${formatAmount(step.amount)} ${step.unit}`,
                      })
                    : t("planNutrition.supplementBy", {
                        amount: `${formatAmount(step.amount)} ${step.unit}`,
                      })}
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
          ? (
              <Animated.View entering={expandEntering} exiting={expandExiting} layout={listLayout} style={styles.block}>
                {GROUPS.map((group) => (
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
                              <View
                                style={[
                                  styles.fill,
                                  {
                                    width: `${ratio * 100}%`,
                                    backgroundColor: toneOf(status),
                                  },
                                ]}
                              />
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
                ))}
              </Animated.View>
            )
          : null}

        <PressableScale
          feedback="selection"
          scaleTo={0.985}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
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
      </Surface>

      <Text variant="caption" tone="textTertiary" style={styles.source}>
        {t("planNutrition.source")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  header: {
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
  card: {
    gap: space.xl,
  },
  fact: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
  },
  factValue: {
    flexShrink: 1,
    maxWidth: "50%",
    textAlign: "right",
  },
  source: {
    paddingHorizontal: space.xs,
  },
  flex: {
    flex: 1,
  },
  block: {
    gap: space.sm,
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
