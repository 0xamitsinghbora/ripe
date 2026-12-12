import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { MinusIcon, PlusIcon } from "lucide-react-native";
import SettingsGroup from "@/components/settings/SettingsGroup";
import SingleSelectSection from "@/components/settings/SingleSelectSection";
import ListRow from "@/components/ui/ListRow";
import PressableScale from "@/components/ui/PressableScale";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import Button from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { isProtected } from "@/lib/body/safety";
import { useProfile } from "@/lib/db/hooks";
import { useTranslation } from "@/lib/i18n";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import {
  canNotify,
  disableNotifications,
  enableNotifications,
  sendDemoNotifications,
  updateNotificationSettings,
  useNotificationSettings,
} from "@/lib/notifications/notifications";
import type { MealSlot, NudgeTone } from "@/lib/notifications/planner";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatTime } from "@/lib/units/temporal";

const STEP_MINUTES = 30;
const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner"];
const TONES: NudgeTone[] = ["balanced", "gentle", "direct"];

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
        feedback="selection"
        accessibilityRole="button"
        hitSlop={(minTouch - 30) / 2}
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
        feedback="selection"
        accessibilityRole="button"
        hitSlop={(minTouch - 30) / 2}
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
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  const profileData = useProfile().data;
  const rollover = profileData?.dayRolloverMinutes ?? 0;
  const protectedUser = !!profileData && isProtected(profileData);
  const settings = useNotificationSettings();
  const [allowed, setAllowed] = useState(true);
  const demoTriggered = useRef(false);

  const triggerPreview = useCallback(async () => {
    const count = await sendDemoNotifications();
    if (count > 0) {
      setAllowed(true);
      Toast.show({ text: t("notificationSettings.previewSent", { count }), variant: "success" });
    } else {
      setAllowed(false);
    }
  }, [t]);

  useEffect(() => {
    if (demo === "1" && !demoTriggered.current) {
      demoTriggered.current = true;
      void triggerPreview();
    }
  }, [demo, triggerPreview]);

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

  const toggle = (key: "mealReminders" | "nudges" | "planUpdates" | "weeklyReport" | "prepReminders") => (value: boolean) => {
    updateNotificationSettings({ [key]: value });
  };

  const toneOptions = TONES.map((tone) => ({
    id: tone,
    title: t(`notificationSettings.tone.${tone}`),
    subtitle: t(`notificationSettings.tone.${tone}Hint`),
  }));

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <ScreenMainTitle description={t("notificationSettings.description")} />

        <View style={styles.groups}>
          <SettingsGroup>
            <ListRow
              title={t("notificationSettings.allow")}
              trailing={
                <Switch
                  value={isOn}
                  accessibilityLabel={t("notificationSettings.allow")}
                  onValueChange={(v) => void toggleAll(v)}
                />
              }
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
                  trailing={
                    <Switch
                      value={settings.mealReminders}
                      accessibilityLabel={t("notificationSettings.mealReminders")}
                      onValueChange={toggle("mealReminders")}
                    />
                  }
                />
                {settings.mealReminders
                  ? SLOTS.map((slot) => {
                      const slotLabel = mealTypeLabel(slot, rollover);
                      const slotOn = settings.mealSlots[slot];
                      return (
                        <ListRow
                          key={slot}
                          title={slotLabel}
                          trailing={
                            <View style={styles.slotTrailing}>
                              {slotOn ? (
                                <TimeStepper
                                  label={slotLabel}
                                  minutes={settings.slotTimes[slot]}
                                  onChange={(m) => {
                                    updateNotificationSettings({ slotTimes: { ...settings.slotTimes, [slot]: m } });
                                  }}
                                />
                              ) : null}
                              <Switch
                                value={slotOn}
                                accessibilityLabel={slotLabel}
                                onValueChange={(v) => {
                                  updateNotificationSettings({ mealSlots: { ...settings.mealSlots, [slot]: v } });
                                }}
                              />
                            </View>
                          }
                        />
                      );
                    })
                  : null}
                <ListRow
                  title={t("notificationSettings.prepReminders")}
                  subtitle={t("notificationSettings.prepRemindersHint")}
                  trailing={
                    <Switch
                      value={settings.prepReminders}
                      accessibilityLabel={t("notificationSettings.prepReminders")}
                      onValueChange={toggle("prepReminders")}
                    />
                  }
                />
                {settings.prepReminders ? (
                  <ListRow
                    title={t("notificationSettings.prepTime")}
                    trailing={
                      <TimeStepper
                        label={t("notificationSettings.prepReminders")}
                        minutes={settings.prepTime}
                        onChange={(m) => {
                          updateNotificationSettings({ prepTime: m });
                        }}
                      />
                    }
                  />
                ) : null}
              </SettingsGroup>

              <SettingsGroup title={t("notificationSettings.progress")}>
                <ListRow
                  title={t("notificationSettings.nudges")}
                  subtitle={t("notificationSettings.nudgesHint")}
                  trailing={
                    <Switch
                      value={settings.nudges}
                      accessibilityLabel={t("notificationSettings.nudges")}
                      onValueChange={toggle("nudges")}
                    />
                  }
                />
                <ListRow
                  title={t("notificationSettings.planUpdates")}
                  subtitle={t("notificationSettings.planUpdatesHint")}
                  trailing={
                    <Switch
                      value={settings.planUpdates}
                      accessibilityLabel={t("notificationSettings.planUpdates")}
                      onValueChange={toggle("planUpdates")}
                    />
                  }
                />
                <ListRow
                  title={t("notificationSettings.weeklyReport")}
                  subtitle={t("notificationSettings.weeklyReportHint")}
                  trailing={
                    <Switch
                      value={settings.weeklyReport}
                      accessibilityLabel={t("notificationSettings.weeklyReport")}
                      onValueChange={toggle("weeklyReport")}
                    />
                  }
                />
              </SettingsGroup>

              {settings.nudges && !protectedUser ? (
                <SingleSelectSection
                  title={t("notificationSettings.toneTitle")}
                  footer={t("notificationSettings.toneFooter")}
                  options={toneOptions}
                  selected={settings.nudgeTone}
                  onSelect={(nudgeTone) => {
                    updateNotificationSettings({ nudgeTone });
                  }}
                />
              ) : null}

              <SettingsGroup>
                <ListRow
                  title={t("notificationSettings.preview")}
                  subtitle={t("notificationSettings.previewHint")}
                  onPress={() => {
                    void triggerPreview();
                  }}
                />
              </SettingsGroup>

              <SettingsGroup
                title={t("notificationSettings.quietHoursTitle")}
                footer={t("notificationSettings.quietHoursFooter")}
              >
                <ListRow
                  title={t("notificationSettings.quietHours")}
                  subtitle={t("notificationSettings.quietHoursHint")}
                  trailing={
                    <Switch
                      value={settings.quietHours.enabled}
                      accessibilityLabel={t("notificationSettings.quietHours")}
                      onValueChange={(enabled) => {
                        updateNotificationSettings({ quietHours: { ...settings.quietHours, enabled } });
                      }}
                    />
                  }
                />
                {settings.quietHours.enabled ? (
                  <>
                    <ListRow
                      title={t("notificationSettings.quietStart")}
                      trailing={
                        <TimeStepper
                          label={t("notificationSettings.quietStart")}
                          minutes={settings.quietHours.start}
                          onChange={(start) => {
                            updateNotificationSettings({ quietHours: { ...settings.quietHours, start } });
                          }}
                        />
                      }
                    />
                    <ListRow
                      title={t("notificationSettings.quietEnd")}
                      trailing={
                        <TimeStepper
                          label={t("notificationSettings.quietEnd")}
                          minutes={settings.quietHours.end}
                          onChange={(end) => {
                            updateNotificationSettings({ quietHours: { ...settings.quietHours, end } });
                          }}
                        />
                      }
                    />
                  </>
                ) : null}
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
  slotTrailing: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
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
