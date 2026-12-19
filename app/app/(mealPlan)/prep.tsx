import { useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import safeGoBack from "@/lib/ui/safeGoBack";
import { ChefHatIcon, ClockIcon, ListChecksIcon } from "lucide-react-native";
import EmptyMealPlan from "@/components/mealPlan/EmptyMealPlan";
import { MEAL_TYPE_LABELS, WEEKDAY_NAMES } from "@/components/mealPlan/planOptions";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorBanner from "@/components/ui/ErrorBanner";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import SafeArea from "@/components/ui/SafeArea";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { getBatchPrepTimeline } from "@/lib/api/client";
import { trackEvent } from "@/lib/analytics";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import {
  batchPrepClientKey,
  extractWeeklyCookedMeals,
} from "@/lib/mealPlan/batchPrep";
import {
  readCachedBatchPrep,
  writeCachedBatchPrep,
} from "@/lib/mealPlan/batchPrepStore";
import { weekPrep } from "@/lib/mealPlan/prep";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { BatchPrepRequest, BatchPrepTimeline } from "@/shared/api";

function formatPrepKind(kind: string, food: string): string {
  switch (kind) {
    case "soak":
      return `Soak ${food}`;
    case "sprout":
      return `Soak ${food} to sprout`;
    case "ferment":
      return `Ferment the batter for ${food}`;
    case "set_curd":
      return `Set curd for ${food}`;
    case "strain_curd":
      return `Hang curd for ${food}`;
    case "marinate":
      return `Marinate ${food}`;
    default:
      return `${kind} ${food}`;
  }
}

/**
 * The week's prep, evening by evening: what to soak, sprout,
 * ferment, set or marinate tonight for the meals of the next days. The same
 * list the evening reminder sends.
 */
export default function PrepListScreen() {
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const { color } = useColors();
  const foodName = useFoodName();
  const evenings = useMemo(
    () => (plan ? weekPrep(plan, new Date()) : []),
    [plan],
  );
  const cookedMeals = useMemo(
    () => (plan ? extractWeeklyCookedMeals(plan) : []),
    [plan],
  );
  const batchRequest = useMemo<BatchPrepRequest | null>(
    () =>
      plan && cookedMeals.length > 0
        ? {
            meals: cookedMeals,
            dietaryPreference: plan.dietaryPreference ?? "none",
            ...(profile.data?.kitchenAppliances?.length
              ? { appliances: profile.data.kitchenAppliances }
              : {}),
          }
        : null,
    [plan, cookedMeals, profile.data?.kitchenAppliances],
  );
  const cacheKey = useMemo(
    () => (batchRequest ? batchPrepClientKey(batchRequest) : null),
    [batchRequest],
  );
  const [timeline, setTimeline] = useState<BatchPrepTimeline | null>(() =>
    cacheKey ? readCachedBatchPrep(cacheKey) : null,
  );
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [batchError, setBatchError] = useState<{
    message: string;
    upgradeRequired?: boolean;
  } | null>(null);
  const aiAllowed = batchRequest !== null;
  const activeTimeline =
    timeline ?? (cacheKey ? readCachedBatchPrep(cacheKey) : null);
  const today = new Date().getDay();

  const generateSundayTimeline = async () => {
    if (!batchRequest || !cacheKey || loadingBatch) return;
    setLoadingBatch(true);
    setBatchError(null);
    try {
      const next = await getBatchPrepTimeline(batchRequest);
      writeCachedBatchPrep(cacheKey, next);
      setTimeline(next);
      trackEvent("batch_prep_generated", {
        meal_count: batchRequest.meals.length,
        total_minutes: next.totalMinutes,
      });
    } catch (error) {
      if (isAuthRequiredError(error)) {
        openAuthSheet({ reason: "Sign in to view Ripe Pro batch prep timelines." });
        setBatchError({ message: "Sign in to load your batch prep timeline." });
        return;
      }
      const gate = getPaywallGateReason(error);
      setBatchError(
        gate
          ? {
              message: "Sunday batch prep timelines unlock with Ripe Pro.",
              upgradeRequired: true,
            }
          : {
              message:
                "Connect to synthesize an AI Sunday timeline; your offline prep checklist below stays ready.",
            },
      );
    } finally {
      setLoadingBatch(false);
    }
  };

  return (
    <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>
      {!plan ? (
        <EmptyMealPlan icon={ListChecksIcon} />
      ) : evenings.length === 0 && !aiAllowed ? (
        <View style={styles.empty}>
          <EmptyState
            icon={ListChecksIcon}
            title="Nothing to prep"
            message="This week's meals need nothing soaked, fermented or set ahead."
            actionLabel="Back to meal plan"
            onAction={() => {
              safeGoBack(router, "/app/(tabs)/diet");
            }}
          />
        </View>
      ) : (
        <FlatList
          contentInsetAdjustmentBehavior="automatic"
          data={evenings}
          keyExtractor={(item) => item.date.toISOString()}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.headerBlock}>
              <View style={styles.heroIntro}>
                <View style={[styles.dietBadge, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
                  <Text variant="overline" tone="diet">
                    Prep schedule
                  </Text>
                </View>
                <Title variant="title1">Prep ahead</Title>
                <Text variant="subhead" tone="textSecondary">
                  What to soak, sprout, ferment, set, or marinate for the week.
                </Text>
              </View>
              {aiAllowed ? (
                <Surface style={styles.batchCard}>
                  <View style={styles.batchHeader}>
                    <View style={styles.batchTitleRow}>
                      <View style={[styles.batchIcon, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
                        <ChefHatIcon
                          size={16}
                          strokeWidth={2}
                          color={color("diet")}
                        />
                      </View>
                      <Text
                        variant="headline"
                        style={styles.flex}
                        numberOfLines={2}
                        ellipsizeMode="tail"
                      >
                        Sunday batch prep (60–90 min)
                      </Text>
                    </View>
                    {activeTimeline ? (
                      <View style={styles.totalRow}>
                        <ClockIcon size={14} color={color("textSecondary")} />
                        <Text variant="caption" tone="textSecondary" numeric>
                          {`${activeTimeline.totalMinutes} min total`}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {loadingBatch ? (
                    <View style={styles.batchSkeleton}>
                      <Text variant="caption" tone="textSecondary">
                        Building parallel Sunday schedule…
                      </Text>
                      <Skeleton style={{ height: 14, width: "86%" }} />
                      {[0, 1].map((idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.batchStep,
                            idx > 0 && {
                              borderTopWidth: StyleSheet.hairlineWidth,
                              borderColor: color("border"),
                            },
                          ]}
                        >
                          <View style={styles.batchMeta}>
                            <Skeleton style={{ height: 12, width: 72 }} />
                            <Skeleton style={{ height: 12, width: 64 }} />
                          </View>
                          <Skeleton
                            style={{ height: 16, width: "68%", marginTop: space.xs }}
                          />
                          <Skeleton
                            style={{ height: 13, width: "92%", marginTop: space.xs }}
                          />
                        </View>
                      ))}
                    </View>
                  ) : activeTimeline ? (
                    <>
                      <Text variant="subhead" tone="textSecondary">
                        {activeTimeline.summary}
                      </Text>
                      <View style={styles.batchSteps}>
                        {activeTimeline.steps.map((step, i) => (
                          <View
                            key={`${step.startMinute}-${i}`}
                            style={[
                              styles.batchStep,
                              i > 0 && {
                                borderTopWidth: StyleSheet.hairlineWidth,
                                borderColor: color("border"),
                              },
                            ]}
                          >
                            <View style={styles.batchMeta}>
                              <Text
                                variant="caption"
                                weight="600"
                                style={[
                                  styles.batchMetaLabel,
                                  { color: color("diet") },
                                ]}
                                numeric
                                numberOfLines={1}
                                ellipsizeMode="tail"
                              >
                                {step.windowLabel}
                              </Text>
                              {step.station ? (
                                <Text
                                  variant="caption"
                                  tone="textTertiary"
                                  style={styles.batchMetaStation}
                                  numberOfLines={1}
                                  ellipsizeMode="tail"
                                >
                                  {step.station}
                                </Text>
                              ) : null}
                            </View>
                            <Text variant="body" weight="600">
                              {step.title}
                            </Text>
                            <Text variant="subhead" tone="textSecondary">
                              {step.detail}
                            </Text>
                          </View>
                        ))}
                      </View>
                      {activeTimeline.storageTips.length > 0 ? (
                        <View
                          style={[
                            styles.tipsBox,
                            { backgroundColor: color("fill") },
                          ]}
                        >
                          <Text variant="subhead" weight="600">
                            Storage & fridge tips
                          </Text>
                          {activeTimeline.storageTips.map((tip, i) => (
                            <Text
                              key={i}
                              variant="caption"
                              tone="textSecondary"
                            >
                              • {tip}
                            </Text>
                          ))}
                        </View>
                      ) : null}
                    </>
                  ) : (
                    <Text variant="subhead" tone="textSecondary">
                      Combine the week’s main cooked dishes into one parallel prep session.
                    </Text>
                  )}

                  {!loadingBatch ? (
                    <Button
                      variant={activeTimeline ? "secondary" : "primary"}
                      size="sm"
                      onPress={() => {
                        void generateSundayTimeline();
                      }}
                    >
                      {activeTimeline
                        ? "Refresh timeline"
                        : "Build Sunday timeline"}
                    </Button>
                  ) : null}

                  {batchError ? (
                    batchError.upgradeRequired ? (
                      <ProUpgradeBanner
                        message={batchError.message}
                        feature="batch_prep"
                        reason="pro"
                      />
                    ) : (
                      <ErrorBanner
                        message={batchError.message}
                        actionLabel="Try again"
                        onAction={() => {
                          void generateSundayTimeline();
                        }}
                        onDismiss={() => {
                          setBatchError(null);
                        }}
                      />
                    )
                  ) : null}
                </Surface>
              ) : null}

              {evenings.length > 0 ? (
                <Text variant="overline" tone="textSecondary">
                  Evening checklist
                </Text>
              ) : null}
            </View>
          }
          renderItem={({ item: { date, tasks } }) => (
            <View style={styles.section}>
              <Text variant="headline">
                {date.getDay() === today
                  ? "Tonight"
                  : `${WEEKDAY_NAMES[date.getDay()]} evening`}
              </Text>
              <Surface padding="none" style={styles.list}>
                {tasks.map((task, i) => (
                  <View
                    key={`${task.kind}:${task.food}`}
                    style={[
                      styles.row,
                      i > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderColor: color("border"),
                      },
                    ]}
                  >
                    <Text variant="body" style={styles.taskText}>
                      {formatPrepKind(task.kind, foodName(task.food))}
                    </Text>
                    <Text variant="caption" tone="textTertiary">
                      {`For ${WEEKDAY_NAMES[task.date.getDay()]} ${task.mealType ? (MEAL_TYPE_LABELS[task.mealType] ?? task.mealType) : ""}`}
                    </Text>
                  </View>
                ))}
              </Surface>
            </View>
          )}
        />
      )}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
  empty: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: gutter,
  },
  content: {
    paddingHorizontal: gutter,
    paddingBottom: space["3xl"],
    gap: space["2xl"],
  },
  headerBlock: {
    gap: space.lg,
  },
  heroIntro: {
    gap: space.xs,
    paddingTop: space.xs,
  },
  dietBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    marginBottom: 2,
  },
  batchIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  section: {
    gap: space.sm,
  },
  list: {
    overflow: "hidden",
  },
  row: {
    gap: 2,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 48,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  taskText: {
    flexShrink: 1,
  },
  batchCard: {
    gap: space.md,
    padding: space.lg,
  },
  batchHeader: {
    gap: space.xs,
  },
  batchTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  batchSteps: {
    gap: 0,
  },
  batchStep: {
    paddingVertical: space.sm,
    gap: 2,
  },
  batchMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.sm,
  },
  batchMetaLabel: {
    flexShrink: 1,
  },
  batchMetaStation: {
    flexShrink: 1,
    textAlign: "right",
  },
  tipsBox: {
    borderRadius: radius.md,
    padding: space.md,
    gap: space.xs,
  },
  batchSkeleton: {
    gap: space.xs,
  },
});
