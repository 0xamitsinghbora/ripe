import { useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ChefHatIcon, ClockIcon, ListChecksIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorBanner from "@/components/ui/ErrorBanner";
import SafeArea from "@/components/ui/SafeArea";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { getBatchPrepTimeline } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import {
  batchPrepClientKey,
  canUseAiBatchPrep,
  extractWeeklyCookedMeals,
} from "@/lib/mealPlan/batchPrep";
import {
  readCachedBatchPrep,
  writeCachedBatchPrep,
} from "@/lib/mealPlan/batchPrepStore";
import { weekPrep } from "@/lib/mealPlan/prep";
import useFoodName from "@/lib/mealPlan/useFoodName";
import {
  isPurchasingAvailable,
  useSubscription,
} from "@/lib/subscription/subscription";
import { useTranslation } from "@/lib/i18n";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { BatchPrepRequest, BatchPrepTimeline } from "@/shared/api";

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

/**
 * The week's prep, evening by evening (ISS-071): what to soak, sprout,
 * ferment, set or marinate tonight for the meals of the next days. The same
 * list the evening reminder sends.
 */
export default function PrepListScreen() {
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const subscription = useSubscription();
  const { color } = useColors();
  const { t, language } = useTranslation();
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
            language,
          }
        : null,
    [plan, cookedMeals, profile.data?.kitchenAppliances, language],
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
    paymentRequired?: boolean;
  } | null>(null);
  const aiAllowed = canUseAiBatchPrep(subscription) && batchRequest !== null;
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
    } catch (error: unknown) {
      if (
        error instanceof ApiRequestError &&
        error.code === "payment_required"
      ) {
        setBatchError({
          message: t("recipe.proRequired"),
          paymentRequired: true,
        });
      } else {
        setBatchError({ message: t("prep.sundayOffline") });
      }
    } finally {
      setLoadingBatch(false);
    }
  };

  return (
    <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>
      {!plan ? (
        <View style={styles.empty}>
          <EmptyState
            icon={ListChecksIcon}
            title={t("dietGen.emptyTitle")}
            message={t("dietGen.emptyMsg")}
            actionLabel={t("dietPlan.generate")}
            onAction={() => {
              router.replace("/app/(mealPlan)/generate");
            }}
          />
        </View>
      ) : evenings.length === 0 && !aiAllowed ? (
        <View style={styles.empty}>
          <EmptyState
            icon={ListChecksIcon}
            title={t("prep.emptyTitle")}
            message={t("prep.emptyMsg")}
            actionLabel={t("recipe.backToPlan")}
            onAction={() => {
              if (router.canGoBack()) router.back();
              else router.replace("/app/(tabs)/diet");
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
              {aiAllowed ? (
                <Surface style={styles.batchCard}>
                  <View style={styles.batchHeader}>
                    <View style={styles.batchTitleRow}>
                      <ChefHatIcon
                        size={16}
                        strokeWidth={2}
                        color={color("accent")}
                      />
                      <Text
                        variant="headline"
                        style={styles.flex}
                        numberOfLines={2}
                        ellipsizeMode="tail"
                      >
                        {t("prep.sundayTitle")}
                      </Text>
                    </View>
                    {activeTimeline ? (
                      <View style={styles.totalRow}>
                        <ClockIcon size={14} color={color("textSecondary")} />
                        <Text variant="caption" tone="textSecondary" numeric>
                          {t("prep.sundayTotal", {
                            minutes: activeTimeline.totalMinutes,
                          })}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {loadingBatch ? (
                    <View style={styles.batchSkeleton}>
                      <Text variant="caption" tone="textSecondary">
                        {t("prep.sundayBuilding")}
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
                            style={{ height: 16, width: "68%", marginTop: 4 }}
                          />
                          <Skeleton
                            style={{ height: 13, width: "92%", marginTop: 4 }}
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
                                  { color: color("accent") },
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
                            {t("prep.sundayStorage")}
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
                      {t("prep.sundaySummary")}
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
                        ? t("prep.sundayRebuild")
                        : t("prep.sundayBuild")}
                    </Button>
                  ) : null}

                  {batchError ? (
                    <ErrorBanner
                      message={batchError.message}
                      actionLabel={
                        batchError.paymentRequired && isPurchasingAvailable()
                          ? t("recipe.upgrade")
                          : t("dietPlan.tryAgain")
                      }
                      onAction={
                        batchError.paymentRequired && isPurchasingAvailable()
                          ? () => {
                              router.push(
                                "/app/paywall?source=profile",
                              );
                            }
                          : () => {
                              void generateSundayTimeline();
                            }
                      }
                      onDismiss={() => {
                        setBatchError(null);
                      }}
                    />
                  ) : null}
                </Surface>
              ) : null}

              {evenings.length > 0 ? (
                <Text variant="subhead" tone="textSecondary">
                  {t("prep.summary")}
                </Text>
              ) : null}
            </View>
          }
          renderItem={({ item: { date, tasks } }) => (
            <View style={styles.section}>
              <Text variant="headline">
                {date.getDay() === today
                  ? t("prep.tonight")
                  : t("prep.evening", {
                      day: t(`meatDays.long.${WEEKDAY_KEYS[date.getDay()]}`),
                    })}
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
                      {t(`prep.kind.${task.kind}`, {
                        food: foodName(task.food),
                      })}
                    </Text>
                    <Text variant="caption" tone="textTertiary">
                      {t("prep.forMeal", {
                        day: t(
                          `meatDays.long.${WEEKDAY_KEYS[task.date.getDay()]}`,
                        ),
                        meal: task.mealType
                          ? t(`mealType.${task.mealType}`)
                          : "",
                      })}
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
    paddingBottom: space["2xl"],
    gap: space.xl,
  },
  headerBlock: {
    gap: space.xl,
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
    gap: 4,
  },
  batchSkeleton: {
    gap: space.xs,
  },
});
