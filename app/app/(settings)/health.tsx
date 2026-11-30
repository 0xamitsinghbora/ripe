import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActivityIcon, FootprintsIcon, ScaleIcon, UtensilsIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import SettingsGroup from "@/components/settings/SettingsGroup";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenHeader, ScreenHeaderBackButton, ScreenHeaderTitle } from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import {
  connectHealth,
  disconnectHealth,
  isHealthSupported,
  openHealthSettings,
  syncHealth,
  useHealthState,
} from "@/lib/health/healthConnect";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";

export default function HealthScreen() {
  const { t } = useTranslation();
  const { connected } = useHealthState();
  const [busy, setBusy] = useState(false);

  const connect = async () => {
    setBusy(true);
    const result = await connectHealth();
    setBusy(false);
    if (result === "connected") {
      Toast.show({ text: t("healthConnect.connected"), variant: "success" });
    } else {
      Toast.show({ text: t(`healthConnect.result.${result}`), variant: "error" });
      if (result === "needs_update") openHealthSettings();
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={t("healthConnect.title")} />
      </ScreenHeader>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <ScreenMainTitle title={t("healthConnect.title")} description={t("healthConnect.description")} />

        <View style={styles.groups}>
          <SettingsGroup title={t("healthConnect.shares")}>
            <ListRow icon={FootprintsIcon} title={t("healthConnect.read.activity")} subtitle={t("healthConnect.read.activityHint")} />
            <ListRow icon={ActivityIcon} title={t("healthConnect.read.workouts")} />
            <ListRow icon={ScaleIcon} title={t("healthConnect.read.weight")} subtitle={t("healthConnect.read.weightHint")} />
            <ListRow icon={UtensilsIcon} title={t("healthConnect.write.nutrition")} subtitle={t("healthConnect.write.nutritionHint")} />
          </SettingsGroup>

          {!isHealthSupported ? (
            <Text variant="subhead" tone="textSecondary">
              {t("healthConnect.androidOnly")}
            </Text>
          ) : connected ? (
            <View style={styles.buttons}>
              <Button
                variant="secondary"
                onPress={() => {
                  void syncHealth().then(() => {
                    Toast.show({ text: t("healthConnect.synced"), variant: "success" });
                  });
                }}
              >
                {t("healthConnect.syncNow")}
              </Button>
              <Button variant="secondary" onPress={openHealthSettings}>
                {t("healthConnect.manage")}
              </Button>
              <Button variant="secondary" onPress={disconnectHealth}>
                {t("healthConnect.disconnect")}
              </Button>
            </View>
          ) : (
            <Button disabled={busy} onPress={() => void connect()}>
              {t("healthConnect.connect")}
            </Button>
          )}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: space.xl,
    marginTop: space.md,
  },
  buttons: {
    gap: space.sm,
  },
});
