import { useRef, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { Share2Icon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { getDietaryPreferenceLabel } from "@/lib/mealPlan/labels";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { ProfileData } from "@/shared/domain";
import {
  decodeHouseholdInvite,
  encodeHouseholdInvite,
  sharedBaseDiet,
} from "@/shared/plans/household";

const PARTNER_DIETS: NonNullable<ProfileData["dietaryPreference"]>[] = [
  "vegetarian",
  "jain",
  "vegan",
  "eggetarian",
  "none",
];

/**
 * Couple / Household shared-kitchen settings.
 * Completely separate from Travel mode and excludes weight logs and cycle
 * data from partner sharing.
 */
export default function HouseholdScreen() {
  const { color } = useColors();
  const profile = useProfile();
  const data = profile.data;
  const saved = data?.household;

  const [enabled, setEnabled] = useState(saved?.enabled ?? false);
  const [diet, setDiet] = useState<NonNullable<ProfileData["dietaryPreference"]>>(
    saved?.partner?.dietaryPreference ?? "vegetarian"
  );
  const [formSeed, setFormSeed] = useState(0);
  const nameRef = useRef(saved?.partner?.name ?? "");
  const caloriesRef = useRef(
    saved?.partner?.targetCalories ? String(saved.partner.targetCalories) : "1600"
  );
  const inviteInputRef = useRef("");

  const persist = (nextEnabled: boolean, partnerName: string, partnerDiet: NonNullable<ProfileData["dietaryPreference"]>, partnerKcal: string) => {
    if (!data) return;
    const kcal = parseInt(partnerKcal.replace(/[^0-9]/g, ""), 10);
    updateProfileData({
      ...data,
      household: {
        enabled: nextEnabled,
        partner: {
          name: partnerName.trim() || "Partner",
          dietaryPreference: partnerDiet,
          ...(Number.isFinite(kcal) && kcal >= 800 && kcal <= 6000 ? { targetCalories: kcal } : {}),
          ...(saved?.partner?.allergies?.length ? { allergies: saved.partner.allergies } : {}),
        },
      },
    });
  };

  const saveForm = () => {
    persist(enabled, nameRef.current, diet, caloriesRef.current);
    haptic.success();
    Toast.show({ text: "Household kitchen saved", variant: "success" });
  };

  const importCode = () => {
    const partner = decodeHouseholdInvite(inviteInputRef.current);
    if (!partner) {
      Toast.show({ text: "That isn't a valid household kitchen code.", variant: "error" });
      return;
    }
    nameRef.current = partner.name;
    setDiet(partner.dietaryPreference);
    caloriesRef.current = String(partner.targetCalories ?? 1600);
    setEnabled(true);
    if (data) {
      updateProfileData({
        ...data,
        household: { enabled: true, partner },
      });
    }
    inviteInputRef.current = "";
    setFormSeed((s) => s + 1);
    haptic.success();
    Toast.show({ text: `Linked kitchen with ${partner.name}`, variant: "success" });
  };

  const shareMyCode = async () => {
    if (!data) return;
    const code = encodeHouseholdInvite(data, "Me", profile.targets.calories);
    await Share.share({ message: code });
  };

  const base = sharedBaseDiet(data?.dietaryPreference, diet);

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        scrollViewProps={{ keyboardShouldPersistTaps: "handled" }}
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle description="Cook one vegetarian base pot together with modular non-veg add-ons and combine cook/grocery quantities." />

        <ListSection>
          <ListRow
            title="Shared kitchen mode"
            subtitle="Scales shared dishes for 2."
            chevron={false}
            trailing={
              <Switch
                value={enabled}
                onValueChange={(on) => {
                  setEnabled(on);
                  persist(on, nameRef.current, diet, caloriesRef.current);
                }}
                accessibilityLabel="Shared kitchen mode"
              />
            }
          />
        </ListSection>

        {enabled ? (
          <View style={styles.form}>
            <Surface padding="lg" style={styles.card}>
              <Title variant="title2" serif>
                Partner kitchen
              </Title>

              <Text variant="overline" tone="textSecondary">
                Partner’s name
              </Text>
              <TextInput
                key={`hh-name-${formSeed}`}
                defaultValue={nameRef.current}
                onChangeText={(txt) => {
                  nameRef.current = txt;
                }}
                placeholder="e.g. Priya"
              />

              <Text variant="overline" tone="textSecondary">
                Partner’s diet
              </Text>
              <View style={styles.chips}>
                {PARTNER_DIETS.map((option) => (
                  <Chip
                    key={option}
                    label={getDietaryPreferenceLabel(option)}
                    selected={diet === option}
                    selectedTone="diet"
                    accessibilityRole="radio"
                    onPress={() => {
                      haptic.selection();
                      setDiet(option);
                    }}
                  />
                ))}
              </View>

              <Text variant="overline" tone="textSecondary">
                Partner’s daily calories (optional)
              </Text>
              <TextInput
                key={`hh-cal-${formSeed}`}
                defaultValue={caloriesRef.current}
                onChangeText={(txt) => {
                  caloriesRef.current = txt;
                }}
                keyboardType="numeric"
                placeholder="1600"
              />

              <Text variant="caption" tone="textSecondary">
                {`Shared family pot uses a ${getDietaryPreferenceLabel(base)} base; separate add-ons stay 1× for you.`}
              </Text>

              <Button onPress={saveForm}>Save</Button>
            </Surface>

            <Surface tone="raised" padding="lg" style={styles.card}>
              <Text variant="overline" tone="textSecondary">
                Link via partner kitchen code
              </Text>
              <TextInput
                key={`hh-code-${formSeed}`}
                defaultValue={inviteInputRef.current}
                onChangeText={(txt) => {
                  inviteInputRef.current = txt;
                }}
                placeholder="Paste RIPE-HH-… code"
              />
              <View style={styles.codeActions}>
                <Button variant="secondary" size="md" style={styles.flex} onPress={importCode}>
                  Use code
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  style={styles.flex}
                  icon={<Share2Icon size={16} color={color("text")} />}
                  onPress={() => void shareMyCode()}
                >
                  Share my code
                </Button>
              </View>
            </Surface>
          </View>
        ) : null}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  form: {
    paddingTop: space["2xl"],
    paddingBottom: space["3xl"],
    gap: space.lg,
  },
  card: {
    gap: space.md,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  codeActions: {
    flexDirection: "row",
    gap: space.sm,
  },
  flex: {
    flex: 1,
  },
});
