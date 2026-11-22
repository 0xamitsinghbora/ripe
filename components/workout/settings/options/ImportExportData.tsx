import SettingsGroup from "../SettingsGroup";
import SettingsItem from "../SettingsItem";
import React, { useRef } from "react";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import { Toast } from "@/components/ui/Toast";
import { useWorkoutContext } from "@/context/WorkoutContext";

const exportFileName = "flow-workout-export.json";

export default function ImportExportData() {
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
        Toast.show({ text: "Invalid file type", variant: "error" });
        return;
      }

      try {
        importData(await new File(asset.uri).text());
      } catch {
        Toast.show({ text: "Invalid data", variant: "error" });
        return;
      }

      Toast.show({ text: "Import successful", variant: "success" });
    } catch {
      Toast.show({ text: "Import failed", variant: "error" });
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
      Toast.show({ text: "Export failed", variant: "error" });
    } finally {
      isBusyRef.current = false;
    }
  };

  return (
    <SettingsGroup>
      <SettingsItem
        text="Import Workout Data"
        onPress={() => {
          void importWorkoutData();
        }}
      />
      <SettingsItem
        text="Export Workout Data"
        onPress={() => {
          void exportWorkoutData();
        }}
      />
    </SettingsGroup>
  );
}
