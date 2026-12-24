import { useRouter } from "expo-router";
import { CameraIcon, FlaskConicalIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import SkinConcernPicker from "@/components/skin/SkinConcernPicker";
import SkinCycleCard from "@/components/skin/SkinCycleCard";
import SkinOwnedProductsCard from "@/components/skin/SkinOwnedProductsCard";
import SkinProductSuggestions from "@/components/skin/SkinProductSuggestions";
import SkinRoutineCard from "@/components/skin/SkinRoutineCard";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import useSkin from "@/lib/skin/useSkin";
import useSkinRoutineTracker from "@/lib/skin/useSkinRoutineTracker";
import { space } from "@/lib/ui/tokens";
import { SKIN_CONCERN_COPY } from "@/shared/skin/skinFood";
import type { SkinClimate, SkinToneBand } from "@/shared/skin/skinRoutine";

const CLIMATE_OPTIONS: readonly { value: SkinClimate; label: string }[] = [
  { value: "humid", label: "Humid" },
  { value: "temperate", label: "Mild" },
  { value: "dry", label: "Dry" },
];

const TONE_OPTIONS: readonly { value: SkinToneBand; label: string }[] = [
  { value: "very_light", label: "Fair" },
  { value: "light_medium", label: "Light-Med" },
  { value: "medium", label: "Medium" },
  { value: "deep", label: "Deep" },
];

/**
 * Skin Sense hub: concerns & climate hint (free), offline AM/PM routine tracker
 * with reaction step-down (Pro), ingredient-spec guides, nutrition link, and
 * offline INCI label checker.
 */
export default function SkinHubScreen() {
  const router = useRouter();
  const { data: profileData } = useProfile();
  const { isPaid } = useEntitlementState();
  const {
    hasAnswer,
    concerns,
    maternity,
    extras,
    ownedProducts,
    focus,
    routine,
    productSpecs,
    saveConcerns,
    updateExtras,
    saveOwnedProduct,
    removeOwnedProduct,
    resumeActives,
  } = useSkin();
  const tracker = useSkinRoutineTracker({
    concerns,
    routine,
    maternity,
    climate: extras.climate,
    toneBand: extras.toneBand,
    fragranceFree: extras.fragranceFree,
  });
  const [isEditing, setIsEditing] = useState(false);

  const showEmptyPrompt = !isEditing && concerns.length === 0;
  const activeBudget = extras.budgetTier ?? "budget";
  const activeClimate = extras.climate ?? "temperate";

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          {showEmptyPrompt ? (
            <Surface style={styles.emptyCard}>
              <Text variant="headline" weight="700">
                Add skin concerns
              </Text>
              <Text variant="subhead" tone="textSecondary">
                Food can help a little. Pick any concerns to nudge your meal plan
                {isPaid ? " and track a simple AM/PM routine." : "."}
              </Text>
              <Button
                variant={isPaid ? "primary" : "secondary"}
                onPress={() => {
                  setIsEditing(true);
                }}
              >
                Add skin concerns
              </Button>
            </Surface>
          ) : isEditing ? (
            <View style={styles.section}>
              <View style={styles.summaryRow}>
                <Text variant="subhead" tone="textSecondary" style={styles.flex}>
                  Pick any that apply. Changes refresh your active meal plan right away.
                </Text>
                {concerns.length > 0 ? (
                  <Chip
                    compact
                    label="Done"
                    selected
                    accessibilityRole="button"
                    onPress={() => {
                      setIsEditing(false);
                    }}
                  />
                ) : null}
              </View>
              <SkinConcernPicker
                value={hasAnswer ? concerns : undefined}
                onChange={(next) => {
                  saveConcerns(next);
                  if (next.length === 0) setIsEditing(false);
                }}
              />
            </View>
          ) : (
            <Surface padding="md" style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryCopy}>
                  <Text variant="caption" weight="700" tone="textSecondary">
                    YOUR FOCUS
                  </Text>
                  <Text variant="subhead" weight="600">
                    {concerns.map((c) => SKIN_CONCERN_COPY[c].label).join(" · ")}
                  </Text>
                </View>
                <Chip
                  compact
                  label="Edit"
                  accessibilityRole="button"
                  accessibilityLabel="Edit skin concerns"
                  onPress={() => {
                    setIsEditing(true);
                  }}
                />
              </View>
              <View style={styles.climateRow}>
                <Text variant="caption" tone="textSecondary">
                  Weather
                </Text>
                <View style={styles.chips}>
                  {CLIMATE_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      compact
                      label={option.label}
                      selected={activeClimate === option.value}
                      accessibilityRole="radio"
                      onPress={() => {
                        updateExtras({
                          climate: option.value === "temperate" ? undefined : option.value,
                        });
                      }}
                    />
                  ))}
                </View>
              </View>
              <View style={styles.prefBlock}>
                <Text variant="caption" tone="textSecondary">
                  Tone (for SPF finish)
                </Text>
                <View style={styles.chips}>
                  {TONE_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      compact
                      label={option.label}
                      selected={extras.toneBand === option.value}
                      accessibilityRole="radio"
                      onPress={() => {
                        updateExtras({
                          toneBand: extras.toneBand === option.value ? undefined : option.value,
                        });
                      }}
                    />
                  ))}
                </View>
              </View>
              <View style={styles.climateRow}>
                <Text variant="caption" tone="textSecondary">
                  Fragrance
                </Text>
                <Chip
                  compact
                  label={extras.fragranceFree ? "Fragrance-free only" : "Any"}
                  selected={Boolean(extras.fragranceFree)}
                  accessibilityRole="checkbox"
                  onPress={() => {
                    updateExtras({ fragranceFree: !extras.fragranceFree });
                  }}
                />
              </View>
            </Surface>
          )}

          <ListSection title="Tools">
            <ListRow
              title="Photo check-in"
              subtitle="Guided daylight observations & private progress timeline"
              icon={CameraIcon}
              onPress={() => {
                router.push("/app/(skin)/check-in");
              }}
            />
            <ListRow
              title="Check an ingredient list"
              subtitle={
                profileData?.sex === "male"
                  ? "Flag fragrance, irritants & routine overlaps offline"
                  : "Flag fragrance, maternity cautions & overlaps offline"
              }
              icon={FlaskConicalIcon}
              onPress={() => {
                router.push("/app/(skin)/scan");
              }}
            />
          </ListSection>

          {concerns.length > 0 ? (
            <>
              <SkinCycleCard concerns={concerns} />
              {isPaid ? (
                <>
                  <SkinRoutineCard
                    routine={routine}
                    todayLog={tracker.todayLog}
                    streak={tracker.streak}
                    consistentDays7d={tracker.consistentDays7d}
                    reactions={tracker.reactions}
                    onToggleStep={tracker.toggleStep}
                    onReportReaction={tracker.reportReaction}
                    onResumeActives={resumeActives}
                  />
                  <SkinOwnedProductsCard
                    ownedProducts={ownedProducts}
                    onAdd={saveOwnedProduct}
                    onRemove={removeOwnedProduct}
                  />
                  <SkinProductSuggestions
                    specs={productSpecs}
                    budgetTier={activeBudget}
                    onChangeBudget={(budgetTier) => {
                      updateExtras({ budgetTier });
                    }}
                  />
                </>
              ) : (
                <ProUpgradeBanner
                  feature="skin"
                  reason="pro"
                  message="Personalized AM/PM skin routines, check-offs, and product guides are part of Ripe Pro. Editing concerns and checking ingredient lists stay free."
                />
              )}

              {focus.reasons.length > 0 ? (
                <Surface style={styles.reasonsCard}>
                  <Text variant="subhead" weight="700">
                    How your plan helps
                  </Text>
                  <View style={styles.reasonsList}>
                    {focus.reasons.map((reason) => (
                      <Text key={reason} variant="caption" tone="textSecondary">
                        {reason}
                      </Text>
                    ))}
                  </View>
                </Surface>
              ) : null}
            </>
          ) : !isPaid ? (
            <ProUpgradeBanner
              feature="skin"
              reason="pro"
              message="Personalized AM/PM skin routines are part of Ripe Pro."
            />
          ) : null}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  section: { gap: space.md },
  summaryCard: { gap: space.sm },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  summaryCopy: { flex: 1, minWidth: 0, gap: 2 },
  climateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingTop: space.xs,
  },
  prefBlock: {
    gap: space.xs,
    paddingTop: space.xs,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  emptyCard: { gap: space.md },
  reasonsCard: { gap: space.sm },
  reasonsList: { gap: space.xs },
});
