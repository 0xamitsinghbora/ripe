import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import SkinConcernPicker from "@/components/skin/SkinConcernPicker";
import SkinRoutineCard from "@/components/skin/SkinRoutineCard";
import Button from "@/components/ui/Button";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import useSkin from "@/lib/skin/useSkin";
import { space } from "@/lib/ui/tokens";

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
        {!isPaid ? (
          <ProUpgradeBanner
            feature="skin"
            reason="pro"
            message="Skin-aware meal plans and routines are part of Ripe Pro."
          />
        ) : showEmptyPrompt ? (
          <Surface style={styles.emptyCard}>
            <Text variant="headline" weight="700">
              Add skin concerns
            </Text>
            <Text variant="subhead" tone="textSecondary">
              Food can help a little. Pick any concerns to nudge your meal plan and see a simple AM/PM routine.
            </Text>
            <Button
              onPress={() => {
                setIsEditing(true);
              }}
            >
              Add skin concerns
            </Button>
          </Surface>
        ) : (
          <View style={styles.stack}>
            <View style={styles.section}>
              <Text variant="subhead" tone="textSecondary">
                Pick any that apply. Changes update your meal plan from the next refresh.
              </Text>
              <SkinConcernPicker
                value={hasAnswer ? concerns : undefined}
                onChange={(next) => {
                  saveConcerns(next);
                  if (next.length === 0) setIsEditing(false);
                }}
              />
            </View>

            {concerns.length > 0 ? (
              <>
                <SkinRoutineCard routine={routine} />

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
  stack: { gap: space.xl },
  section: { gap: space.md },
  emptyCard: { gap: space.md },
  reasonsCard: { gap: space.sm },
  reasonsList: { gap: space.xs },
});
