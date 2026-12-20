import { ChevronRightIcon, PlusIcon, Share2Icon } from "lucide-react-native";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import PartnerSheet from "@/components/settings/PartnerSheet";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableRow from "@/components/ui/PressableRow";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { getDietaryPreferenceLabel } from "@/lib/mealPlan/labels";
import { radius, space, type FamilyKey } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import type { HouseholdSettings, ProfileData } from "@/shared/domain";
import { encodeHouseholdInvite } from "@/shared/plans/household";
import { formatInteger } from "@/shared/math";

type PersonProps = {
  family: FamilyKey;
  name: string;
  kcal: number | undefined;
  diet: ProfileData["dietaryPreference"];
  onPress?: () => void;
};

/** One person at the table: their label's first letter, calories and diet. */
function Person({ family, name, kcal, diet, onPress }: PersonProps) {
  const { color } = useColors();
  const { tint, ink } = useColorFamily(family);
  const about = [
    kcal === undefined ? undefined : `${formatInteger(kcal)} kcal`,
    getDietaryPreferenceLabel(diet ?? "none"),
  ]
    .filter(Boolean)
    .join(" · ");
  const content = (
    <>
      <View style={[styles.circle, { backgroundColor: tint }]}>
        <Text weight="800" color={ink}>
          {name.charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={styles.text}>
        <Text weight="600" numberOfLines={2}>
          {name}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric>
          {about}
        </Text>
      </View>
    </>
  );
  if (!onPress) {
    return (
      <View accessible style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <PressableRow accessibilityRole="button" accessibilityLabel={`${name}, ${about}`} onPress={onPress} style={styles.row}>
      {content}
      <ChevronRightIcon size={18} color={color("textTertiary")} />
    </PressableRow>
  );
}

/** YU-07: who you cook for, so portions and shopping fit everyone. */
export default function HouseholdScreen() {
  const { color } = useColors();
  const { data, targets } = useProfile();
  const [isEditing, setIsEditing] = useState(false);
  if (!data) return null;

  const { household } = data;
  const partner = household?.partner;
  const save = (next: HouseholdSettings | undefined) => {
    updateProfileData({ ...data, household: next });
  };
  const remove = () => {
    save(undefined);
    Toast.show({
      text: `${partner?.name ?? "Partner"} removed`,
      action: {
        label: "Undo",
        onPress: () => {
          save(household);
        },
      },
    });
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <ListSection>
            <Person family="train" name="You" kcal={targets.calories} diet={data.dietaryPreference} />
            {partner ? (
              <Person
                family="water"
                name={partner.name}
                kcal={partner.targetCalories}
                diet={partner.dietaryPreference}
                onPress={() => {
                  setIsEditing(true);
                }}
              />
            ) : null}
          </ListSection>

          {partner ? (
            <ListSection>
              <ListRow
                title="Cook for both of us"
                subtitle="Portions and shopping for two. The dish is the same."
                trailing={
                  <Switch
                    value={household.enabled}
                    accessibilityLabel="Cook for both of us"
                    onValueChange={(enabled) => {
                      save({ ...household, enabled });
                    }}
                  />
                }
              />
              <ListRow title={`Remove ${partner.name}`} chevron={false} onPress={remove} />
            </ListSection>
          ) : (
            <Button
              size="lg"
              variant="secondary"
              icon={<PlusIcon size={20} color={color("text")} />}
              onPress={() => {
                setIsEditing(true);
              }}
            >
              Add someone
            </Button>
          )}

          <Text variant="caption" tone="textSecondary" style={styles.note}>
            Only your own meals count toward your targets.
          </Text>

          <ListSection footer="Your calories, diet and allergies, so they can add you in their Ripe. Never your weight or cycle.">
            <ListRow
              icon={Share2Icon}
              title="Share my kitchen code"
              chevron={false}
              onPress={() => {
                void Share.share({ message: encodeHouseholdInvite(data, "Partner", targets.calories) });
              }}
            />
          </ListSection>
        </View>
      </ScreenMainScrollView>
      <PartnerSheet
        visible={isEditing}
        partner={partner}
        myDiet={data.dietaryPreference}
        onClose={() => {
          setIsEditing(false);
        }}
        onSave={(next) => {
          save({ enabled: household?.enabled ?? true, partner: next });
          setIsEditing(false);
          Toast.show({ text: `Cooking for you and ${next.name}`, variant: "success" });
        }}
      />
    </ScreenMain>
  );
}

const CIRCLE = 40;

const styles = StyleSheet.create({
  stack: { gap: space.md },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingEnd: space.lg },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: radius.full, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  text: { flex: 1, minWidth: 0 },
  note: { paddingHorizontal: space.xs },
});
