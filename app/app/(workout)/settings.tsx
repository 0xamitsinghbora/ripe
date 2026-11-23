import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import { ChevronLeftIcon } from "lucide-react-native";

import DummyData from "@/components/workout/settings/options/DummyData";
import ImportExportData from "@/components/workout/settings/options/ImportExportData";
import SettingsGroup from "@/components/workout/settings/SettingsGroup";
import SettingsItem from "@/components/workout/settings/SettingsItem";
import WorkoutSetupModal from "@/components/workout/WorkoutSetupModal";
import Button from "@/components/workout/ui/Button";
import SafeArea from "@/components/workout/ui/SafeArea";
import Title from "@/components/workout/ui/Title";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import RTLMirror from "@/components/ui/RTLMirror";
import { useTranslation } from "@/lib/i18n";

export default function WorkoutSettingsScreen() {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const router = useRouter();
  const [setupModalVisible, setSetupModalVisible] = useState(false);

  return (
    <SafeArea>
      <View style={styles.titleRow}>
        <Button
          variant="ghost"
          text={false}
          accessibilityLabel={t("common.back")}
          containerStyle={styles.backContainer}
          pressableStyle={styles.backPressable}
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace("/app" as Href);
            }
          }}
        >
          <RTLMirror><ChevronLeftIcon color={getColor("foreground")} /></RTLMirror>
        </Button>
        <Title>{t("workout.workoutSettings")}</Title>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        overScrollMode="never"
      >
        <SettingsGroup>
          <SettingsItem
            text={t("wsetup.settingsItem")}
            onPress={() => {
              setSetupModalVisible(true);
            }}
          />
        </SettingsGroup>

        <DummyData />
        <ImportExportData />
      </ScrollView>

      <WorkoutSetupModal
        visible={setupModalVisible}
        onClose={() => {
          setSetupModalVisible(false);
        }}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingBottom: 18,
    marginLeft: -8,
  },
  backContainer: {
    borderRadius: 999,
  },
  backPressable: {
    height: 40,
    width: 40,
    padding: 0,
    borderRadius: 999,
  },
});
