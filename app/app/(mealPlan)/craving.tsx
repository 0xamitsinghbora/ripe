import { memo, useCallback, useMemo, useRef, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { LegendList, type LegendListRenderItemProps } from "@legendapp/list/react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { type Href, useRouter } from "expo-router";
import { LinkIcon, SparklesIcon, StarIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorBanner from "@/components/ui/ErrorBanner";
import SafeArea from "@/components/ui/SafeArea";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { generateCravingRecipe, importRecipeUrl, rateCatalogRecipe } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { useProfile } from "@/lib/db/hooks";
import { saveCatalogRecipe } from "@/lib/db/repositories/recipeRepository";
import { useTranslation } from "@/lib/i18n";
import { isPurchasingAvailable } from "@/lib/subscription/subscription";
import { haptic } from "@/lib/ui/haptics";
import { gutter, radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { RecipeCatalogResponse } from "@/shared/api";
import type { DietaryPreference } from "@/shared/plans";

const PLAN = "/app/(mealPlan)" as Href;
const RATING_STARS = [1, 2, 3, 4, 5] as const;
const SKELETON_INGREDIENTS = [0, 1, 2, 3] as const;
const SKELETON_STEPS = [0, 1, 2] as const;

type CravingRow =
  | {
      key: string;
      kind: "header";
      name: string;
      source: RecipeCatalogResponse["recipe"]["source"];
      calories?: number;
      estimatedCostInr?: number;
    }
  | { key: string; kind: "ingredient"; name: string; foodId?: string; amount: string; lastInGroup: boolean }
  | { key: string; kind: "step"; index: number; text: string; lastInGroup: boolean }
  | {
      key: string;
      kind: "footer";
      fridgeLifeDays?: number;
      reheatMethod?: string;
    };

const keyExtractor = (item: CravingRow) => item.key;
const getItemType = (item: CravingRow) => item.kind;

const CravingHeaderRow = memo(function CravingHeaderRow({
  name,
  source,
  calories,
  estimatedCostInr,
}: {
  name: string;
  source: RecipeCatalogResponse["recipe"]["source"];
  calories?: number;
  estimatedCostInr?: number;
}) {
  const { color } = useColors();
  const { t } = useTranslation();

  return (
    <View style={[{ backgroundColor: color("surface") }, styles.resultTop]}>
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <Text variant="title2" numberOfLines={3} ellipsizeMode="tail">
            {name}
          </Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={1} ellipsizeMode="tail">
            {source === "community_verified"
              ? t("craving.communityVerified")
              : t("craving.sourceTag", { source })}
          </Text>
        </View>
        {calories !== undefined ? (
          <View style={styles.kcalCol}>
            <Text variant="headline" numeric>
              {calories} kcal
            </Text>
            {estimatedCostInr ? (
              <Text variant="caption" tone="textSecondary" numeric>
                ~₹{estimatedCostInr}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
});

const CravingIngredientRow = memo(function CravingIngredientRow({
  name,
  foodId,
  amount,
  lastInGroup,
}: {
  name: string;
  foodId?: string;
  amount: string;
  lastInGroup: boolean;
}) {
  const { color } = useColors();

  return (
    <View style={[{ backgroundColor: color("surface") }, styles.resultRow, lastInGroup ? styles.groupEnd : styles.groupItem]}>
      <View style={styles.ingRow}>
        <Text variant="subhead" style={styles.flex} numberOfLines={2} ellipsizeMode="tail">
          {name} {foodId ? `(${foodId})` : ""}
        </Text>
        <Text
          variant="subhead"
          tone="textSecondary"
          numeric
          numberOfLines={2}
          ellipsizeMode="tail"
          style={styles.ingAmount}
        >
          {amount}
        </Text>
      </View>
    </View>
  );
});

const CravingStepRow = memo(function CravingStepRow({
  index,
  text,
  lastInGroup,
}: {
  index: number;
  text: string;
  lastInGroup: boolean;
}) {
  const { color } = useColors();

  return (
    <View style={[{ backgroundColor: color("surface") }, styles.resultRow, lastInGroup ? styles.groupEnd : styles.groupItem]}>
      <Text variant="body" tone="textSecondary">
        {index + 1}. {text}
      </Text>
    </View>
  );
});

const CravingFooterRow = memo(function CravingFooterRow({
  fridgeLifeDays,
  reheatMethod,
  confirmed,
  userRating,
  ratingError,
  onConfirmSave,
  onViewPlan,
  onRate,
  onDismissRatingError,
}: {
  fridgeLifeDays?: number;
  reheatMethod?: string;
  confirmed: boolean;
  userRating: number;
  ratingError: { stars: number; message: string } | null;
  onConfirmSave: () => void;
  onViewPlan: () => void;
  onRate: (stars: number) => void;
  onDismissRatingError: () => void;
}) {
  const { color } = useColors();
  const { t } = useTranslation();

  return (
    <View style={[{ backgroundColor: color("surface") }, styles.resultBottom]}>
      {fridgeLifeDays !== undefined && reheatMethod ? (
        <Text variant="caption" tone="textSecondary">
          {t("craving.fridgeTip", { days: fridgeLifeDays, method: reheatMethod })}
        </Text>
      ) : null}

      <Button
        variant={confirmed ? "secondary" : "primary"}
        onPress={confirmed ? onViewPlan : onConfirmSave}
      >
        {confirmed ? t("craving.savedDone") : t("craving.confirmIngredients")}
      </Button>

      <View style={styles.ratingRow}>
        <Text variant="caption" tone="textSecondary">
          {t("craving.ratePrompt")}
        </Text>
        <View style={styles.stars}>
          {RATING_STARS.map((star) => {
            const active = userRating >= star;
            return (
              <Button
                key={star}
                size="sm"
                variant={active ? "primary" : "secondary"}
                accessibilityLabel={String(star)}
                onPress={() => {
                  onRate(star);
                }}
              >
                <View style={styles.starButton}>
                  <Text variant="subhead" weight="600" tone={active ? "onAccent" : "text"}>
                    {star}
                  </Text>
                  <StarIcon
                    size={14}
                    strokeWidth={2}
                    color={active ? color("onAccent") : color("text")}
                    fill={active ? color("onAccent") : "transparent"}
                  />
                </View>
              </Button>
            );
          })}
        </View>
        {ratingError ? (
          <ErrorBanner
            message={ratingError.message}
            actionLabel={t("dietPlan.tryAgain")}
            onAction={() => {
              onRate(ratingError.stars);
            }}
            onDismiss={onDismissRatingError}
          />
        ) : null}
      </View>
    </View>
  );
});

/**
 * Layer 2 Craving Generator & YouTube / Reels URL Importer with 1-tap Confirm Ingredients
 * and community rating promotion (`>= 3` ratings at `>= 4.0`) (ISS-083).
 */
export default function CravingRecipeScreen() {
  const { color } = useColors();
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile().data;

  const [mode, setMode] = useState<"craving" | "import">("craving");
  const [promptSeed, setPromptSeed] = useState<{ key: number; text: string }>({ key: 0, text: "" });
  const cravingPromptRef = useRef("");
  const budgetInrRef = useRef("100");
  const importUrlRef = useRef("");
  const importTextRef = useRef("");
  const targetKcalRef = useRef("450");
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState<{ message: string; paymentRequired?: boolean } | null>(null);
  const [ratingError, setRatingError] = useState<{ stars: number; message: string } | null>(null);
  const [result, setResult] = useState<RecipeCatalogResponse["recipe"] | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [userRating, setUserRating] = useState<number>(0);
  const promptInputRef = useRef<TextInput>(null);
  const urlInputRef = useRef<TextInput>(null);

  const diet = (profile?.dietaryPreference ?? "none") as DietaryPreference;
  const allergies = useMemo(
    () => (profile?.allergies ?? []).filter((a) => a !== "none"),
    [profile?.allergies]
  );

  const runAction = useCallback(
    async (overridePrompt?: string) => {
      const promptValue = (overridePrompt ?? cravingPromptRef.current).trim();
      const urlValue = importUrlRef.current.trim();
      const textValue = importTextRef.current.trim();
      if (mode === "craving" && !promptValue) {
        Toast.show({ text: t("craving.promptRequired"), variant: "error" });
        return;
      }
      if (mode === "import" && !urlValue && !textValue) {
        Toast.show({ text: t("craving.importRequired"), variant: "error" });
        return;
      }
      setLoading(true);
      setErrorState(null);
      setRatingError(null);
      setConfirmed(false);
      setUserRating(0);
      try {
        const parsedKcal = Number(targetKcalRef.current);
        const parsedBudget = Number(budgetInrRef.current);
        const targetCalories = parsedKcal > 0 ? Math.round(parsedKcal) : undefined;
        const res =
          mode === "craving"
            ? await generateCravingRecipe({
                prompt: promptValue,
                maxBudgetInr: parsedBudget > 0 ? Math.round(parsedBudget) : undefined,
                targetCalories,
                dietaryPreference: diet,
                allergies,
                appliances: profile?.kitchenAppliances,
              })
            : await importRecipeUrl({
                url: urlValue || undefined,
                rawText: textValue || undefined,
                targetCalories,
                dietaryPreference: diet,
                allergies,
                appliances: profile?.kitchenAppliances,
              });
        setResult(res.recipe);
        haptic.success();
      } catch (error: unknown) {
        if (error instanceof ApiRequestError && error.code === "payment_required") {
          setErrorState({ message: t("recipe.proRequired"), paymentRequired: true });
        } else if (
          error instanceof ApiRequestError &&
          (error.code === "ai_unavailable" || error.code === "rate_limited" || error.code === "upstream_failed")
        ) {
          setErrorState({ message: t("recipe.aiUnavailable") });
        } else {
          setErrorState({ message: t("craving.failed") });
        }
      } finally {
        setLoading(false);
      }
    },
    [allergies, diet, mode, profile?.kitchenAppliances, t]
  );

  const handleConfirmSave = useCallback(() => {
    if (!result) return;
    saveCatalogRecipe(result);
    setConfirmed(true);
    haptic.success();
    Toast.show({ text: t("craving.confirmedSaved", { name: result.name }), variant: "success" });
  }, [result, t]);

  const handleViewPlan = useCallback(() => {
    router.push(PLAN);
  }, [router]);

  const handleRate = useCallback(
    async (stars: number) => {
      if (!result) return;
      const prevRating = userRating;
      setUserRating(stars);
      setRatingError(null);
      try {
        const updated = await rateCatalogRecipe({ recipeId: result.id, rating: stars });
        setResult((prev) =>
          prev
            ? {
                ...prev,
                averageRating: updated.averageRating,
                ratingCount: updated.ratingCount,
                source: updated.source,
              }
            : prev
        );
        haptic.selection();
      } catch {
        setUserRating(prevRating);
        setRatingError({ stars, message: t("craving.ratingFailed") });
      }
    },
    [result, t, userRating]
  );

  const handleRateSync = useCallback(
    (stars: number) => {
      void handleRate(stars);
    },
    [handleRate]
  );

  const handleDismissRatingError = useCallback(() => {
    setRatingError(null);
  }, []);

  const tabLabels = useMemo(() => [t("craving.tabCraving"), t("craving.tabImport")], [t]);

  const resultRows = useMemo<CravingRow[]>(() => {
    if (!result || loading) return [];
    const rows: CravingRow[] = [
      {
        key: "header",
        kind: "header",
        name: result.name,
        source: result.source,
        calories: result.nutrition?.calories,
        estimatedCostInr: result.estimatedCostInr,
      },
    ];
    result.ingredients.forEach((ing, idx) => {
      rows.push({
        key: `ing-${ing.name}-${idx}`,
        kind: "ingredient",
        name: ing.name,
        foodId: ing.foodId,
        amount: ing.amount,
        lastInGroup: idx === result.ingredients.length - 1,
      });
    });
    result.steps.forEach((step, idx) => {
      rows.push({
        key: `step-${idx}`,
        kind: "step",
        index: idx,
        text: step,
        lastInGroup: idx === result.steps.length - 1,
      });
    });
    rows.push({
      key: "footer",
      kind: "footer",
      fridgeLifeDays: result.batchPrepNotes?.fridgeLifeDays,
      reheatMethod: result.batchPrepNotes?.reheatMethod,
    });
    return rows;
  }, [result, loading]);

  const formHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        <SegmentedControl
          options={tabLabels}
          selectedOption={mode === "craving" ? tabLabels[0] : tabLabels[1]}
          onChange={(opt) => {
            setMode(opt === tabLabels[1] ? "import" : "craving");
            setErrorState(null);
          }}
        />

        <Surface padding="lg" style={styles.card}>
          {mode === "craving" ? (
            <>
              <Text variant="headline">{t("craving.promptLabel")}</Text>
              <TextInput
                key={`craving-prompt-${promptSeed.key}`}
                ref={promptInputRef}
                defaultValue={promptSeed.text}
                onChangeText={(txt) => {
                  cravingPromptRef.current = txt;
                  if (errorState) setErrorState(null);
                }}
                placeholder={t("craving.promptPlaceholder")}
                placeholderTextColor={color("textTertiary")}
                style={[styles.input, { color: color("text"), borderColor: color("border"), backgroundColor: color("surface") }]}
              />
              <View style={styles.row}>
                <View style={styles.half}>
                  <Text variant="caption" tone="textSecondary" numberOfLines={1} ellipsizeMode="tail">{t("craving.targetKcalLabel")}</Text>
                  <TextInput
                    defaultValue={targetKcalRef.current}
                    onChangeText={(txt) => {
                      targetKcalRef.current = txt;
                    }}
                    keyboardType="numeric"
                    style={[styles.input, { color: color("text"), borderColor: color("border"), backgroundColor: color("surface") }]}
                  />
                </View>
                <View style={styles.half}>
                  <Text variant="caption" tone="textSecondary" numberOfLines={1} ellipsizeMode="tail">{t("craving.budgetInrLabel")}</Text>
                  <TextInput
                    defaultValue={budgetInrRef.current}
                    onChangeText={(txt) => {
                      budgetInrRef.current = txt;
                    }}
                    keyboardType="numeric"
                    style={[styles.input, { color: color("text"), borderColor: color("border"), backgroundColor: color("surface") }]}
                  />
                </View>
              </View>
            </>
          ) : (
            <>
              <Text variant="headline">{t("craving.urlLabel")}</Text>
              <TextInput
                ref={urlInputRef}
                defaultValue={importUrlRef.current}
                onChangeText={(txt) => {
                  importUrlRef.current = txt;
                  if (errorState) setErrorState(null);
                }}
                autoCapitalize="none"
                placeholder={t("craving.urlPlaceholder")}
                placeholderTextColor={color("textTertiary")}
                style={[styles.input, { color: color("text"), borderColor: color("border"), backgroundColor: color("surface") }]}
              />
              <Text variant="caption" tone="textSecondary">{t("craving.pasteLabel")}</Text>
              <TextInput
                defaultValue={importTextRef.current}
                onChangeText={(txt) => {
                  importTextRef.current = txt;
                  if (errorState) setErrorState(null);
                }}
                multiline
                placeholder={t("craving.pastePlaceholder")}
                placeholderTextColor={color("textTertiary")}
                style={[styles.input, styles.multiline, { color: color("text"), borderColor: color("border"), backgroundColor: color("surface") }]}
              />
            </>
          )}
          <Button
            disabled={loading}
            onPress={() => {
              void runAction();
            }}
          >
            {loading
              ? mode === "craving"
                ? t("craving.generating")
                : t("craving.importing")
              : mode === "craving"
                ? t("craving.generateButton")
                : t("craving.importButton")}
          </Button>
        </Surface>

        {errorState && !loading ? (
          <ErrorBanner
            message={errorState.message}
            actionLabel={
              errorState.paymentRequired && isPurchasingAvailable()
                ? t("recipe.upgrade")
                : t("dietPlan.tryAgain")
            }
            onAction={
              errorState.paymentRequired && isPurchasingAvailable()
                ? () => {
                    router.push("/app/paywall?source=profile" as Href);
                  }
                : () => {
                    void runAction();
                  }
            }
            onDismiss={() => {
              setErrorState(null);
            }}
          />
        ) : null}
      </View>
    ),
    [color, errorState, loading, mode, promptSeed, router, runAction, t, tabLabels]
  );

  const emptyComponent = useMemo(
    () =>
      loading ? (
        <Surface padding="lg" style={styles.skeletonCard}>
          <View style={styles.headerRow}>
            <View style={[styles.flex, { gap: space.xs }]}>
              <Skeleton style={{ height: 22, width: "74%" }} />
              <Skeleton style={{ height: 12, width: "42%" }} />
            </View>
            <View style={styles.kcalCol}>
              <Skeleton style={{ height: 18, width: 68 }} />
              <Skeleton style={{ height: 12, width: 40, marginTop: 4 }} />
            </View>
          </View>
          <View style={styles.skeletonGroup}>
            {SKELETON_INGREDIENTS.map((idx) => (
              <View key={idx} style={styles.ingRow}>
                <Skeleton style={{ height: 14, width: idx % 2 === 0 ? "58%" : "44%" }} />
                <Skeleton style={{ height: 14, width: 52 }} />
              </View>
            ))}
          </View>
          <View style={styles.skeletonGroup}>
            {SKELETON_STEPS.map((idx) => (
              <Skeleton key={idx} style={{ height: 15, width: idx === 2 ? "72%" : "94%" }} />
            ))}
          </View>
        </Surface>
      ) : !errorState ? (
        <EmptyState
          icon={mode === "craving" ? SparklesIcon : LinkIcon}
          title={mode === "craving" ? t("craving.emptyTitle") : t("craving.importEmptyTitle")}
          message={mode === "craving" ? t("craving.emptyMsg") : t("craving.importEmptyMsg")}
          actionLabel={mode === "craving" ? t("craving.tryExample") : t("craving.pasteLink")}
          onAction={() => {
            if (mode === "craving") {
              const example = t("craving.examplePrompt");
              cravingPromptRef.current = example;
              setPromptSeed((prev) => ({ key: prev.key + 1, text: example }));
              void runAction(example);
            } else {
              urlInputRef.current?.focus();
            }
          }}
        />
      ) : null,
    [errorState, loading, mode, runAction, t]
  );

  const renderItem = useCallback(
    ({ item }: LegendListRenderItemProps<CravingRow>) => {
      if (item.kind === "header") {
        return (
          <CravingHeaderRow
            name={item.name}
            source={item.source}
            calories={item.calories}
            estimatedCostInr={item.estimatedCostInr}
          />
        );
      }
      if (item.kind === "ingredient") {
        return (
          <CravingIngredientRow
            name={item.name}
            foodId={item.foodId}
            amount={item.amount}
            lastInGroup={item.lastInGroup}
          />
        );
      }
      if (item.kind === "step") {
        return (
          <CravingStepRow
            index={item.index}
            text={item.text}
            lastInGroup={item.lastInGroup}
          />
        );
      }
      return (
        <CravingFooterRow
          fridgeLifeDays={item.fridgeLifeDays}
          reheatMethod={item.reheatMethod}
          confirmed={confirmed}
          userRating={userRating}
          ratingError={ratingError}
          onConfirmSave={handleConfirmSave}
          onViewPlan={handleViewPlan}
          onRate={handleRateSync}
          onDismissRatingError={handleDismissRatingError}
        />
      );
    },
    [confirmed, handleConfirmSave, handleDismissRatingError, handleRateSync, handleViewPlan, ratingError, userRating]
  );

  return (
    <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <LegendList
          contentInsetAdjustmentBehavior="automatic"
          data={resultRows}
          keyExtractor={keyExtractor}
          getItemType={getItemType}
          recycleItems
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={formHeader}
          ListEmptyComponent={emptyComponent}
          renderItem={renderItem}
        />
      </KeyboardAvoidingView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 0 },
  starButton: { flexDirection: "row", alignItems: "center", gap: space.xs },
  content: { padding: gutter, paddingBottom: space["2xl"] },
  headerBlock: { gap: space.lg, marginBottom: space.lg },
  card: { gap: space.md },
  resultTop: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: space.lg,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  resultRow: { paddingHorizontal: space.lg },
  groupItem: { paddingBottom: space.xs },
  groupEnd: { paddingBottom: space.md },
  resultBottom: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
    gap: space.md,
  },
  row: { flexDirection: "row", gap: space.md },
  half: { flex: 1, minWidth: 0, gap: space.xs },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    ...typeScale.body,
  },
  multiline: { minHeight: 84, textAlignVertical: "top" },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  kcalCol: { alignItems: "flex-end", flexShrink: 0 },
  list: { gap: space.xs },
  ingRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: space.sm },
  ingAmount: { flexShrink: 1, maxWidth: "42%", textAlign: "right" },
  skeletonCard: { gap: space.lg },
  skeletonGroup: { gap: space.sm },
  ratingRow: { gap: space.xs, paddingTop: space.xs },
  stars: { flexDirection: "row", gap: space.xs, flexWrap: "wrap" },
});
