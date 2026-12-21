import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import SkinConcernPicker from "@/components/skin/SkinConcernPicker";
import SkinRoutineCard from "@/components/skin/SkinRoutineCard";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import useSkin from "@/lib/skin/useSkin";
import { space } from "@/lib/ui/tokens";
import { SKIN_CONCERN_COPY } from "@/shared/skin/skinFood";

/**
 * Skin settings (Ripe Pro): edit concerns (refreshes the active meal plan when
 * one exists), view the product-type AM/PM routine, and see how the plan helps.
 */
export default function SkinScreen() {
  const { isPaid } = useEntitlementState();
  const { hasAnswer, concerns, focus, routine, saveConcerns } = useSkin();
  const [isEditing, setIsEditing] = useState(false);

  const showEmptyPrompt = !isEditing && concerns.length === 0;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        {showEmptyPrompt ? (
          <View style={styles.stack}>
            <Surface style={styles.emptyCard}>
              <Text variant="headline" weight="700">
                Add skin concerns
              </Text>
              <Text variant="subhead" tone="textSecondary">
                Food can help a little. Pick any concerns to nudge your meal plan{isPaid ? " and see a simple AM/PM routine." : "."}
              </Text>
              <Button
                onPress={() => {
                  setIsEditing(true);
                }}
              >
                Add skin concerns
              </Button>
            </Surface>
            {!isPaid ? (
              <ProUpgradeBanner
                feature="skin"
                reason="pro"
                message="Personalized AM/PM skin routines are part of Ripe Pro."
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.stack}>
            {isEditing ? (
              <View style={styles.section}>
                <View style={styles.summaryRow}>
                  <Text variant="subhead" tone="textSecondary" style={styles.flex}>
                    Pick any that apply. Changes update your meal plan from the next refresh.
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
              </Surface>
            )}

            {concerns.length > 0 ? (
              <>
                {isPaid ? (
                  <SkinRoutineCard routine={routine} />
                ) : (
                  <ProUpgradeBanner
                    feature="skin"
                    reason="pro"
                    message="Personalized AM/PM skin routines are part of Ripe Pro. You can always view or edit your concerns here."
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
            ) : null}
          </View>
        )}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  section: { gap: space.md },
  summaryCard: { gap: space.xs },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  summaryCopy: { flex: 1, minWidth: 0, gap: 2 },
  flex: { flex: 1, minWidth: 0 },
  emptyCard: { gap: space.md },
  reasonsCard: { gap: space.sm },
  reasonsList: { gap: space.xs },
});
