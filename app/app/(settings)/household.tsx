import { useRef, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { Share2Icon, ShieldCheckIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { useTranslation } from "@/lib/i18n";
import { getDietaryPreferenceLabel } from "@/lib/mealPlan/labels";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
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
 * Couple / Household shared-kitchen settings (ISS-032 / IN-06).
 * Completely separate from Travel mode and strictly excludes weight logs,
 * safety conditions, and cycle data from partner sharing.
 */
export default function HouseholdScreen() {
  const { t } = useTranslation();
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
          name: partnerName.trim() || t("household.defaultPartner"),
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
    Toast.show({ text: t("household.saved"), variant: "success" });
  };

  const importCode = () => {
    const partner = decodeHouseholdInvite(inviteInputRef.current);
    if (!partner) {
      Toast.show({ text: t("household.invalidCode"), variant: "error" });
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
    Toast.show({ text: t("household.imported", { name: partner.name }), variant: "success" });
  };

  const shareMyCode = async () => {
    if (!data) return;
    const code = encodeHouseholdInvite(data, t("household.myName"), profile.targets.calories);
    await Share.share({ message: code });
  };

  const base = sharedBaseDiet(data?.dietaryPreference, diet);

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        scrollViewProps={{ keyboardShouldPersistTaps: "handled" }}
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle description={t("household.description")} />

        <ListSection>
          <ListRow
            title={t("household.enable")}
            subtitle={t("household.enableHint")}
            chevron={false}
            trailing={
              <Switch
                value={enabled}
                onValueChange={(on) => {
                  setEnabled(on);
                  persist(on, nameRef.current, diet, caloriesRef.current);
                }}
                accessibilityLabel={t("household.enable")}
              />
            }
          />
        </ListSection>

        <Surface padding="md" style={styles.privacyCard}>
          <View style={styles.privacyHeader}>
            <ShieldCheckIcon size={18} color={color("accent")} />
            <Text variant="subhead" weight="600">
              {t("household.privacyTitle")}
            </Text>
          </View>
          <Text variant="caption" tone="textSecondary">
            {t("household.privacyBody")}
          </Text>
        </Surface>

        {enabled ? (
          <View style={styles.form}>
            <Text variant="subhead" weight="600" tone="textSecondary">
              {t("household.partnerName")}
            </Text>
            <TextInput
              key={`hh-name-${formSeed}`}
              defaultValue={nameRef.current}
              onChangeText={(txt) => {
                nameRef.current = txt;
              }}
              placeholder={t("household.partnerNameHint")}
            />

            <Text variant="subhead" weight="600" tone="textSecondary">
              {t("household.partnerDiet")}
            </Text>
            <View style={styles.chips}>
              {PARTNER_DIETS.map((option) => {
                const isOn = diet === option;
                return (
                  <PressableScale
                    key={option}
                    onPress={() => {
                      haptic.selection();
                      setDiet(option);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isOn }}
                    style={[
                      styles.chip,
                      isOn
                        ? { backgroundColor: color("text"), borderColor: color("text") }
                        : { backgroundColor: color("surface"), borderColor: color("border") },
                    ]}
                  >
                    <Text variant="subhead" style={{ color: isOn ? color("bg") : color("text") }}>
                      {getDietaryPreferenceLabel(option, data?.country)}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <Text variant="subhead" weight="600" tone="textSecondary">
              {t("household.partnerCalories")}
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
              {t("household.basePreview", {
                diet: getDietaryPreferenceLabel(base, data?.country),
              })}
            </Text>

            <Button onPress={saveForm}>{t("common.save")}</Button>

            <View style={styles.codeBlock}>
              <Text variant="subhead" weight="600" tone="textSecondary">
                {t("household.linkCodeTitle")}
              </Text>
              <TextInput
                key={`hh-code-${formSeed}`}
                defaultValue={inviteInputRef.current}
                onChangeText={(txt) => {
                  inviteInputRef.current = txt;
                }}
                placeholder={t("household.codePlaceholder")}
              />
              <View style={styles.codeActions}>
                <Button variant="secondary" size="md" style={styles.flex} onPress={importCode}>
                  {t("household.applyCode")}
                </Button>
                <Button variant="secondary" size="md" style={styles.flex} onPress={() => void shareMyCode()}>
                  <Share2Icon size={16} color={color("text")} />
                  <Text variant="subhead">{t("household.shareMine")}</Text>
                </Button>
              </View>
            </View>
          </View>
        ) : null}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  privacyCard: {
    marginTop: space.md,
    gap: space.xs,
  },
  privacyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  form: {
    paddingTop: space.xl,
    paddingBottom: space["2xl"],
    gap: space.md,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  chip: {
    minHeight: minTouch,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  codeBlock: {
    paddingTop: space.md,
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
