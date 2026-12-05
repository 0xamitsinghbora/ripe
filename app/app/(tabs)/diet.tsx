import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import { RefreshCwIcon, ScanBarcodeIcon } from "lucide-react-native";

import DietEmpty from "@/components/diet/DietEmpty";
import DietPlanView from "@/components/diet/DietPlanView";
import BarcodeScannerModal from "@/components/nutrition/BarcodeScannerModal";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

const GENERATE = "/app/(mealPlan)/generate" as Href;

export default function DietTabScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const currentData = profile.data;
  const { color } = useColors();

  const [barcodeScannerVisible, setBarcodeScannerVisible] = useState(false);

  const openGenerate = () => {
    router.push(GENERATE);
  };

  const openScanner = () => {
    setBarcodeScannerVisible(true);
  };

  const header = (
    <View style={styles.header}>
      <Text variant="title1">{t("diet.title")}</Text>
      <View style={styles.headerActions}>
        <PressableScale hitSlop={4}
          accessibilityLabel={t("dietPlan.scanBarcode")}
          onPress={openScanner}
          style={[styles.headerBtn, { backgroundColor: color("surface") }]}
        >
          <ScanBarcodeIcon size={20} strokeWidth={1.75} color={color("text")} />
        </PressableScale>
        {plan ? (
          <PressableScale hitSlop={4}
            accessibilityLabel={t("dietPlan.regenerate")}
            onPress={openGenerate}
            style={[styles.headerBtn, { backgroundColor: color("surface") }]}
          >
            <RefreshCwIcon size={20} strokeWidth={1.75} color={color("text")} />
          </PressableScale>
        ) : null}
      </View>
    </View>
  );

  let body: React.ReactNode;

  if (!plan) {
    const diet =
      currentData?.dietaryPreference === "vegetarian"
        ? t("dietPlan.vegetarian")
        : currentData?.dietaryPreference === "vegan"
          ? t("dietPlan.vegan")
          : t("dietPlan.noPreference");
    const allergies =
      currentData?.allergies && currentData.allergies.length > 0 && !currentData.allergies.includes("none")
        ? currentData.allergies.join(", ")
        : t("dietPlan.none");

    body = (
      <DietEmpty
        calories={profile.targets.calories}
        diet={diet}
        allergies={allergies}
        budget={t(`dietPlan.tier.${currentData?.monthlyBudget ?? "moderate"}`, undefined, currentData?.monthlyBudget)}
        onGenerate={openGenerate}
        onScan={openScanner}
      />
    );
  } else {
    body = <DietPlanView plan={plan} onRegenerate={openGenerate} />;
  }

  return (
    <SafeArea edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {header}
        {body}
      </ScrollView>
      <BarcodeScannerModal
        visible={barcodeScannerVisible}
        onClose={() => {
          setBarcodeScannerVisible(false);
        }}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scroll: {
    gap: space.xl,
    paddingBottom: space["2xl"],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: space.sm,
  },
  headerActions: {
    flexDirection: "row",
    gap: space.sm,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
