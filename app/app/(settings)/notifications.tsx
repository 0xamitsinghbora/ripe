import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { MinusIcon, PlusIcon } from "lucide-react-native";
import SingleSelectSection from "@/components/settings/SingleSelectSection";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import Button from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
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
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatTime } from "@/lib/units/temporal";
import { dayRollover } from "@/shared/domain";

const STEP_MINUTES = 30;
const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner"];
const TONES: NudgeTone[] = ["balanced", "gentle", "direct"];

const TONE_COPY: Record<NudgeTone, { title: string; hint: string }> = {
  balanced: {
    title: "Focus coach",
    hint: "Motivating reminders tied to your reasons, without guilt",
  },
  gentle: {
    title: "Gentle",
    hint: "Calm, low-pressure check-ins",
  },
  direct: {
    title: "Direct",
    hint: "Tough-love accountability when you miss a day",
  },
};

function TimeStepper({ minutes, onChange, label }: { minutes: number; onChange: (m: number) => void; label: string }) {
  const { color } = useColors();
  const time = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60).getTime();
  const step = (dir: 1 | -1) => {
    onChange((minutes + dir * STEP_MINUTES + 24 * 60) % (24 * 60));
  };
  const stepSize = space["3xl"];
  const hitMargin = (minTouch - stepSize) / 2;

  return (
    <View style={styles.stepper}>
      <PressableScale
        feedback="selection"
        accessibilityRole="button"
        hitSlop={hitMargin}
        onPress={() => { step(-1); }}
        accessibilityLabel={`${label} reminder earlier`}
        style={[
          styles.stepButton,
          { backgroundColor: color("fill"), borderColor: color("border") },
        ]}
      >
        <MinusIcon size={16} color={color("text")} />
      </PressableScale>
      <Text variant="subhead" numeric style={styles.time}>
        {formatTime(time)}
      </Text>
      <PressableScale
        feedback="selection"
        accessibilityRole="button"
        hitSlop={hitMargin}
        onPress={() => { step(1); }}
        accessibilityLabel={`${label} reminder later`}
        style={[
          styles.stepButton,
          { backgroundColor: color("fill"), borderColor: color("border") },
        ]}
      >
        <PlusIcon size={16} color={color("text")} />
      </PressableScale>
    </View>
  );
}

export default function NotificationSettingsScreen() {
  const { color } = useColors();
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  const profileData = useProfile().data;
  const rollover = dayRollover(profileData);
  const settings = useNotificationSettings();
  const [allowed, setAllowed] = useState(true);
  const demoTriggered = useRef(false);

  const triggerPreview = useCallback(async () => {
    const count = await sendDemoNotifications();
    if (count > 0) {
      setAllowed(true);
      Toast.show({ text: `Sending ${count} sample notifications in a few seconds`, variant: "success" });
    } else {
      setAllowed(false);
    }
  }, []);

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

  const toggle = (key: "mealReminders" | "nudges" | "planUpdates" | "weeklyReport" | "prepReminders" | "waterReminders") => (value: boolean) => {
    updateNotificationSettings({ [key]: value });
  };

  const toneOptions = TONES.map((tone) => ({
    id: tone,
    title: TONE_COPY[tone].title,
    subtitle: TONE_COPY[tone].hint,
  }));

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <ScreenMainTitle description="Reminders skip any meal you've already logged." />

        <View style={styles.groups}>
          <ListSection>
            <ListRow
              title="Allow notifications"
              trailing={
                <Switch
                  value={isOn}
                  accessibilityLabel="Allow notifications"
                  onValueChange={(v) => void toggleAll(v)}
                />
              }
            />
          </ListSection>

          {settings.enabled && !allowed ? (
            <Surface
              padding="md"
              style={[
                styles.blocked,
                {
                  borderColor: color("warning", 0.4),
                  backgroundColor: color("warning", 0.1),
                },
              ]}
            >
              <Text variant="subhead" tone="text">
                Notifications are turned off for Ripe in your phone’s settings.
              </Text>
              <Button size="sm" variant="secondary" onPress={() => void Linking.openSettings()}>
                Open settings
              </Button>
            </Surface>
          ) : null}

          {isOn ? (
            <>
              <ListSection title="Meals and water" footer="Only enabled slots remind you, and meal pings pause automatically after a quiet day so you're never spammed.">
                <ListRow
                  title="Meal reminders"
                  trailing={
                    <Switch
                      value={settings.mealReminders}
                      accessibilityLabel="Meal reminders"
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
                  title="Water reminders"
                  subtitle="Twice in the afternoon, until you reach your goal"
                  trailing={
                    <Switch
                      value={settings.waterReminders}
                      accessibilityLabel="Water reminders"
                      onValueChange={toggle("waterReminders")}
                    />
                  }
                />
                <ListRow
                  title="Prep reminders"
                  subtitle="What to soak, ferment or set for tomorrow's meals."
                  trailing={
                    <Switch
                      value={settings.prepReminders}
                      accessibilityLabel="Prep reminders"
                      onValueChange={toggle("prepReminders")}
                    />
                  }
                />
                {settings.prepReminders ? (
                  <ListRow
                    title="Reminder time"
                    trailing={
                      <TimeStepper
                        label="Prep reminders"
                        minutes={settings.prepTime}
                        onChange={(m) => {
                          updateNotificationSettings({ prepTime: m });
                        }}
                      />
                    }
                  />
                ) : null}
              </ListSection>

              <ListSection title="Progress">
                <ListRow
                  title="Streak and come-back nudges"
                  subtitle="When your streak is about to end, or you've been away"
                  trailing={
                    <Switch
                      value={settings.nudges}
                      accessibilityLabel="Streak and come-back nudges"
                      onValueChange={toggle("nudges")}
                    />
                  }
                />
                <ListRow
                  title="Plan check-ins"
                  subtitle="Weekly plan update, measuring-tape reminder"
                  trailing={
                    <Switch
                      value={settings.planUpdates}
                      accessibilityLabel="Plan check-ins"
                      onValueChange={toggle("planUpdates")}
                    />
                  }
                />
                <ListRow
                  title="Weekly report"
                  subtitle="From your coach, Sunday evening"
                  trailing={
                    <Switch
                      value={settings.weeklyReport}
                      accessibilityLabel="Weekly report"
                      onValueChange={toggle("weeklyReport")}
                    />
                  }
                />
              </ListSection>

              {settings.nudges ? (
                <SingleSelectSection
                  title="Reminder tone"
                  options={toneOptions}
                  selected={settings.nudgeTone}
                  onSelect={(nudgeTone) => {
                    updateNotificationSettings({ nudgeTone });
                  }}
                />
              ) : null}

              <ListSection>
                <ListRow
                  title="Send sample notifications"
                  subtitle="Preview streak and come-back nudges in a few seconds"
                  onPress={() => {
                    void triggerPreview();
                  }}
                />
              </ListSection>

              <ListSection
                title="Quiet hours"
                footer="Pauses non-fasting alerts while you sleep and limits alerts to at most 3 well-spaced reminders per day."
              >
                <ListRow
                  title="Quiet hours"
                  subtitle="No reminders during sleep hours"
                  trailing={
                    <Switch
                      value={settings.quietHours.enabled}
                      accessibilityLabel="Quiet hours"
                      onValueChange={(enabled) => {
                        updateNotificationSettings({ quietHours: { ...settings.quietHours, enabled } });
                      }}
                    />
                  }
                />
                {settings.quietHours.enabled ? (
                  <>
                    <ListRow
                      title="Starts"
                      trailing={
                        <TimeStepper
                          label="Starts"
                          minutes={settings.quietHours.start}
                          onChange={(start) => {
                            updateNotificationSettings({ quietHours: { ...settings.quietHours, start } });
                          }}
                        />
                      }
                    />
                    <ListRow
                      title="Ends"
                      trailing={
                        <TimeStepper
                          label="Ends"
                          minutes={settings.quietHours.end}
                          onChange={(end) => {
                            updateNotificationSettings({ quietHours: { ...settings.quietHours, end } });
                          }}
                        />
                      }
                    />
                  </>
                ) : null}
              </ListSection>
            </>
          ) : null}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: space["2xl"],
    marginTop: space.md,
    paddingBottom: space["2xl"],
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
    width: space["3xl"],
    height: space["3xl"],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
  time: {
    minWidth: space["4xl"] + space.lg,
    textAlign: "center",
  },
});
