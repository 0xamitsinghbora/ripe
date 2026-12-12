import React, { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";

import DummyData from "@/components/workout/settings/options/DummyData";
import ImportExportData from "@/components/workout/settings/options/ImportExportData";
import SettingsGroup from "@/components/workout/settings/SettingsGroup";
import SettingsItem from "@/components/workout/settings/SettingsItem";
import WorkoutSetupModal from "@/components/workout/WorkoutSetupModal";
import SafeArea from "@/components/ui/SafeArea";
import { useTranslation } from "@/lib/i18n";
import { gutter, space } from "@/lib/ui/tokens";

export default function WorkoutSettingsScreen() {
  const { t } = useTranslation();
  const [setupModalVisible, setSetupModalVisible] = useState(false);

  return (
    <SafeArea edges={["left", "right", "bottom"]} style={styles.safeArea}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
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
  safeArea: {
    paddingHorizontal: gutter,
  },
  container: {
    paddingTop: space.sm,
    paddingBottom: space["2xl"],
    gap: space.lg,
  },
});
