import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { getDietaryPreferenceLabel } from "@/lib/mealPlan/labels";
import { space } from "@/lib/ui/tokens";
import type { HouseholdPartner, ProfileData } from "@/shared/domain";
import { decodeHouseholdInvite, sharedBaseDiets } from "@/shared/plans/household";
import { formatNumber } from "@/shared/math";

type Diet = NonNullable<ProfileData["dietaryPreference"]>;

const DIETS: Diet[] = ["vegetarian", "jain", "vegan", "eggetarian", "none"];
const KCAL = { min: 800, max: 6000 };

type Props = {
  visible: boolean;
  partner: HouseholdPartner | undefined;
  myDiet: ProfileData["dietaryPreference"];
  onClose: () => void;
  onSave: (partner: HouseholdPartner) => void;
};

function PartnerForm({ partner, myDiet, onSave }: Omit<Props, "visible" | "onClose">) {
  const [name, setName] = useState(partner?.name ?? "");
  const [diet, setDiet] = useState<Diet>(partner?.dietaryPreference ?? "vegetarian");
  const [kcal, setKcal] = useState(partner?.targetCalories ? String(partner.targetCalories) : "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<"kcal" | "code" | null>(null);

  const save = () => {
    const calories = kcal.trim() === "" ? undefined : Number(kcal.replace(/[^0-9]/g, ""));
    if (calories !== undefined && (calories < KCAL.min || calories > KCAL.max)) {
      setError("kcal");
      return;
    }
    onSave({
      ...partner,
      name: name.trim() || "Partner",
      dietaryPreference: diet,
      targetCalories: calories,
    });
  };
  const useTheirCode = () => {
    const theirs = decodeHouseholdInvite(code);
    if (theirs) onSave(theirs);
    else setError("code");
  };

  return (
    <>
      <Text variant="title2" accessibilityRole="header">
        {partner ? partner.name : "Add someone"}
      </Text>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TextInput label="What you call them" value={name} onChangeText={setName} placeholder="Partner" />
        <View style={styles.group}>
          <Text variant="caption" weight="700">
            They eat
          </Text>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {DIETS.map((option) => (
              <Chip
                key={option}
                label={getDietaryPreferenceLabel(option)}
                selected={diet === option}
                accessibilityRole="radio"
                onPress={() => {
                  setDiet(option);
                }}
              />
            ))}
          </View>
          <Text variant="caption" tone="textSecondary">
            {`You'll share a ${sharedBaseDiets(myDiet, diet)
              .map((d) => getDietaryPreferenceLabel(d).toLowerCase())
              .join(" + ")} dish; extras are cooked for one.`}
          </Text>
        </View>
        <View style={styles.group}>
          <TextInput
            label="Calories a day (optional)"
            value={kcal}
            onChangeText={(text) => {
              setKcal(text);
              setError(null);
            }}
            keyboardType="number-pad"
            placeholder="1600"
            suffix="kcal"
          />
          {error === "kcal" ? (
            <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
              {`Enter a number from ${KCAL.min} to ${formatNumber(KCAL.max)}.`}
            </Text>
          ) : null}
        </View>
        <Button size="lg" onPress={save}>
          Save
        </Button>
        {partner ? null : (
          <View style={styles.group}>
            <TextInput
              label="Or paste the code they shared"
              value={code}
              onChangeText={(text) => {
                setCode(text);
                setError(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="RIPE-HH-…"
            />
            {error === "code" ? (
              <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
                {"That code doesn't work. Ask them to share it again."}
              </Text>
            ) : null}
            <Button variant="secondary" disabled={code.trim() === ""} onPress={useTheirCode}>
              Use code
            </Button>
          </View>
        )}
      </ScrollView>
    </>
  );
}

/** Who you cook for: a label, what they eat and, if known, their calories. */
export default function PartnerSheet({ visible, onClose, ...form }: Props) {
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <PartnerForm {...form} />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: space.lg, paddingBottom: space.xs },
  group: { gap: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
