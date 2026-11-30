import { useEffect, useState } from "react";
import { AppState, Linking, StyleSheet, Switch, View } from "react-native";
import { MinusIcon, PlusIcon } from "lucide-react-native";
import SettingsGroup from "@/components/settings/SettingsGroup";
import ListRow from "@/components/ui/ListRow";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import Button from "@/components/ui/Button";
import { ScreenHeader, ScreenHeaderBackButton, ScreenHeaderTitle } from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { useTranslation } from "@/lib/i18n";
import {
  canNotify,
  disableNotifications,
  enableNotifications,
  updateNotificationSettings,
  useNotificationSettings,
} from "@/lib/notifications/notifications";
import type { MealSlot } from "@/lib/notifications/planner";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatTime } from "@/lib/units/temporal";

const STEP_MINUTES = 30;
const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner"];

function TimeStepper({ minutes, onChange, label }: { minutes: number; onChange: (m: number) => void; label: string }) {
  const { color } = useColors();
  const { t } = useTranslation();
  const time = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60).getTime();
  const step = (dir: 1 | -1) => {
    onChange((minutes + dir * STEP_MINUTES + 24 * 60) % (24 * 60));
  };
  return (
    <View style={styles.stepper}>
      <PressableScale
        hitSlop={6}
        onPress={() => { step(-1); }}
        accessibilityLabel={t("notificationSettings.earlier", { name: label })}
        style={[styles.stepButton, { backgroundColor: color("fill") }]}
      >
        <MinusIcon size={16} color={color("text")} />
      </PressableScale>
      <Text variant="subhead" numeric style={styles.time}>
        {formatTime(time)}
      </Text>
      <PressableScale
        hitSlop={6}
        onPress={() => { step(1); }}
        accessibilityLabel={t("notificationSettings.later", { name: label })}
        style={[styles.stepButton, { backgroundColor: color("fill") }]}
      >
        <PlusIcon size={16} color={color("text")} />
      </PressableScale>
    </View>
  );
}

export default function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const settings = useNotificationSettings();
  const [allowed, setAllowed] = useState(true);

  // The user may flip the permission in system settings and come back.
  useEffect(() => {
    const check = () => void canNotify().then(setAllowed);
    check();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") check();
    });
    return () => { sub.remove(); };
  }, []);

  const isOn = settings.enabled && allowed;

  const toggleAll = async (next: boolean) => {
    if (!next) {
      disableNotifications();
      return;
    }
    const granted = await enableNotifications();
    setAllowed(granted);
  };

  const toggle = (key: "mealReminders" | "nudges" | "planUpdates" | "weeklyReport") => (value: boolean) => {
    updateNotificationSettings({ [key]: value });
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={t("notificationSettings.title")} />
      </ScreenHeader>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <ScreenMainTitle title={t("notificationSettings.title")} description={t("notificationSettings.description")} />

        <View style={styles.groups}>
          <SettingsGroup>
            <ListRow
              title={t("notificationSettings.allow")}
              trailing={<Switch value={isOn} onValueChange={(v) => void toggleAll(v)} />}
            />
          </SettingsGroup>

          {settings.enabled && !allowed ? (
            <View style={styles.blocked}>
              <Text variant="subhead" tone="textSecondary">
                {t("notificationSettings.blocked")}
              </Text>
              <Button size="sm" variant="secondary" onPress={() => void Linking.openSettings()}>
                {t("notificationSettings.openSettings")}
              </Button>
            </View>
          ) : null}

          {isOn ? (
            <>
              <SettingsGroup title={t("notificationSettings.meals")} footer={t("notificationSettings.mealsFooter")}>
                <ListRow
                  title={t("notificationSettings.mealReminders")}
                  trailing={<Switch value={settings.mealReminders} onValueChange={toggle("mealReminders")} />}
                />
                {settings.mealReminders
                  ? SLOTS.map((slot) => (
                      <ListRow
                        key={slot}
                        title={t(`mealType.${slot}`)}
                        trailing={
                          <TimeStepper
                            label={t(`mealType.${slot}`)}
                            minutes={settings.slotTimes[slot]}
                            onChange={(m) => {
                              updateNotificationSettings({ slotTimes: { ...settings.slotTimes, [slot]: m } });
                            }}
                          />
                        }
                      />
                    ))
                  : null}
              </SettingsGroup>

              <SettingsGroup title={t("notificationSettings.progress")}>
                <ListRow
                  title={t("notificationSettings.nudges")}
                  subtitle={t("notificationSettings.nudgesHint")}
                  trailing={<Switch value={settings.nudges} onValueChange={toggle("nudges")} />}
                />
                <ListRow
                  title={t("notificationSettings.planUpdates")}
                  subtitle={t("notificationSettings.planUpdatesHint")}
                  trailing={<Switch value={settings.planUpdates} onValueChange={toggle("planUpdates")} />}
                />
                <ListRow
                  title={t("notificationSettings.weeklyReport")}
                  subtitle={t("notificationSettings.weeklyReportHint")}
                  trailing={<Switch value={settings.weeklyReport} onValueChange={toggle("weeklyReport")} />}
                />
              </SettingsGroup>
            </>
          ) : null}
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
  blocked: {
    gap: space.sm,
    alignItems: "flex-start",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  stepButton: {
    width: 30,
    height: 30,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  time: {
    minWidth: 64,
    textAlign: "center",
  },
});
