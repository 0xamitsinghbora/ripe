import SettingsGroup from "../SettingsGroup";
import SettingsItem from "../SettingsItem";
import React, { useRef } from "react";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import { Toast } from "@/components/ui/Toast";
import { useWorkoutContext } from "@/context/WorkoutContext";
import { useTranslation } from "@/lib/i18n";

const exportFileName = "ripe-workout-export.json";

export default function ImportExportData() {
  const { t } = useTranslation();
  const { exportData, importData } = useWorkoutContext();

  // Both actions hand off to another app. Latch before awaiting so a double tap
  // can't open two pickers or run two share sheets over the same file.
  const isBusyRef = useRef(false);

  const importWorkoutData = async () => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;

    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: "application/json",
      });
      if (res.canceled) {
        return;
      }

      const asset = res.assets.at(0);
      if (asset?.mimeType !== "application/json") {
        Toast.show({ text: t("dataIO.invalidType"), variant: "error" });
        return;
      }

      try {
        importData(await new File(asset.uri).text());
      } catch {
        Toast.show({ text: t("dataIO.invalidData"), variant: "error" });
        return;
      }

      Toast.show({ text: t("dataIO.importOk"), variant: "success" });
    } catch {
      Toast.show({ text: t("dataIO.importFailed"), variant: "error" });
    } finally {
      isBusyRef.current = false;
    }
  };

  const exportWorkoutData = async () => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;

    try {
      const file = new File(Paths.document, exportFileName);
      if (file.exists) {
        file.delete();
      }
      file.create();
      file.write(exportData());

      await Sharing.shareAsync(file.uri, { mimeType: "application/json" });
    } catch {
      Toast.show({ text: t("dataIO.exportFailed"), variant: "error" });
    } finally {
      isBusyRef.current = false;
    }
  };

  return (
    <SettingsGroup>
      <SettingsItem
        text={t("dataIO.import")}
        onPress={() => {
          void importWorkoutData();
        }}
      />
      <SettingsItem
        text={t("dataIO.export")}
        onPress={() => {
          void exportWorkoutData();
        }}
      />
    </SettingsGroup>
  );
}
