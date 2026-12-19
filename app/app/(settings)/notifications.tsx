import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import ReminderSheets, { toneName, type ReminderSheet } from "@/components/settings/ReminderSheets";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Stepper from "@/components/ui/Stepper";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import {
  canNotify,
  disableNotifications,
  enableNotifications,
  sendDemoNotifications,
  unmuteNotificationKind,
  updateNotificationSettings,
  useNotificationSettings,
} from "@/lib/notifications/notifications";
import { MAX_PER_DAY_RANGE } from "@/lib/notifications/planner";
import { pausedKinds } from "@/lib/notifications/reminderSummary";
import { space } from "@/lib/ui/tokens";
import { clockTime } from "@/lib/units/clockTime";
import { dayRollover } from "@/shared/domain";

type Toggle = "mealReminders" | "nudges" | "planUpdates" | "weeklyReport" | "prepReminders" | "waterReminders";

/** YU-08: each reminder says when it fires, and the rules that keep them few. */
export default function RemindersScreen() {
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  const rollover = dayRollover(useProfile().data);
  const settings = useNotificationSettings();
  const [isAllowed, setIsAllowed] = useState(true);
  const [sheet, setSheet] = useState<ReminderSheet | null>(null);
  const demoShown = useRef(false);

  const sendSamples = useCallback(async () => {
    const count = await sendDemoNotifications();
    setIsAllowed(count > 0);
    if (count > 0) Toast.show({ text: `${count} samples on their way`, variant: "success" });
  }, []);

  useEffect(() => {
    if (demo !== "1" || demoShown.current) return;
    demoShown.current = true;
    void sendSamples();
  }, [demo, sendSamples]);

  // The user may flip the permission in system settings and come back.
  useEffect(() => {
    const check = () => void canNotify().then(setIsAllowed);
    check();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => {
      sub.remove();
    };
  }, []);

  const isOn = settings.enabled && isAllowed;
  const toggleAll = (next: boolean) => {
    if (!next) {
      disableNotifications();
      return;
    }
    void enableNotifications().then((granted) => {
      setIsAllowed(granted);
      // Refused before: only the phone's settings can undo that.
      if (!granted) updateNotificationSettings({ enabled: true });
    });
  };

  const toggleRow = (key: Toggle, title: string, subtitle: string) => (
    <ListRow
      title={title}
      subtitle={subtitle}
      trailing={
        <Switch
          value={settings[key]}
          accessibilityLabel={title}
          onValueChange={(on) => {
            updateNotificationSettings({ [key]: on });
          }}
        />
      }
    />
  );
  const opens = (which: ReminderSheet) => () => {
    setSheet(which);
  };

  const { quietHours } = settings;
  const paused = pausedKinds(settings.mutedKinds);
  const mealTimes = (["breakfast", "lunch", "dinner"] as const)
    .filter((slot) => settings.mealSlots[slot])
    .map((slot) => clockTime(settings.slotTimes[slot]));
  const [least, most] = MAX_PER_DAY_RANGE;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          {settings.enabled && !isAllowed ? (
            <Surface style={styles.blocked}>
              <Text weight="700">Notifications are off for Ripe</Text>
              <Button variant="secondary" onPress={() => void Linking.openSettings()}>
                Open settings
              </Button>
            </Surface>
          ) : (
            <ListSection>
              <ListRow
                title="Reminders"
                subtitle={isOn ? "Never for something you've already logged" : "Off. Nothing is sent."}
                trailing={<Switch value={isOn} accessibilityLabel="Reminders" onValueChange={toggleAll} />}
              />
            </ListSection>
          )}

          {isOn ? (
            <>
              <ListSection>
                {toggleRow("mealReminders", "Meals", "At your usual times, if not logged")}
                {settings.mealReminders ? (
                  <ListRow title="Meal times" subtitle={mealTimes.join(" · ") || "None"} onPress={opens("meals")} />
                ) : null}
                {toggleRow("waterReminders", "Water", `${clockTime(14 * 60)} and ${clockTime(17 * 60)}, until you reach your goal`)}
                {toggleRow("prepReminders", "Prep for tomorrow", "When something needs soaking or setting")}
                {settings.prepReminders ? (
                  <ListRow title="Prep time" value={clockTime(settings.prepTime)} onPress={opens("prep")} />
                ) : null}
                {toggleRow("nudges", "Streak saver", "In the evening if nothing is logged, or when you've been away")}
                {toggleRow("planUpdates", "Plan check-ins", "Once a week, when your plan is due")}
                {toggleRow("weeklyReport", "Weekly report", `Sunday, ${clockTime(19 * 60)}`)}
              </ListSection>

              <ListSection footer="Reminders stop on their own if you ignore one kind for a week.">
                <ListRow
                  title="Quiet hours"
                  value={quietHours.enabled ? `${clockTime(quietHours.start)} to ${clockTime(quietHours.end)}` : "Off"}
                  onPress={opens("quiet")}
                />
                <ListRow
                  title="Most per day"
                  trailing={
                    <Stepper
                      value={settings.maxPerDay}
                      label={String(settings.maxPerDay)}
                      min={least}
                      max={most}
                      accessibilityLabel="Most reminders per day"
                      onDecrement={() => {
                        updateNotificationSettings({ maxPerDay: settings.maxPerDay - 1 });
                      }}
                      onIncrement={() => {
                        updateNotificationSettings({ maxPerDay: settings.maxPerDay + 1 });
                      }}
                    />
                  }
                />
                <ListRow title="How they sound" value={toneName(settings.nudgeTone)} onPress={opens("tone")} />
                <ListRow
                  title="Send me a few samples"
                  chevron={false}
                  onPress={() => {
                    void sendSamples();
                  }}
                />
              </ListSection>

              {paused.map(({ kind, name }) => (
                <View key={kind} style={styles.paused}>
                  <Text variant="caption" tone="textSecondary" style={styles.flex}>
                    {`Paused because you didn't open them: ${name}`}
                  </Text>
                  <Button
                    size="sm"
                    variant="text"
                    accessibilityLabel={`Turn back on: ${name}`}
                    onPress={() => {
                      unmuteNotificationKind(kind);
                    }}
                  >
                    Turn back on
                  </Button>
                </View>
              ))}
            </>
          ) : null}
        </View>
      </ScreenMainScrollView>
      <ReminderSheets
        sheet={sheet}
        rollover={rollover}
        onClose={() => {
          setSheet(null);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  blocked: { gap: space.md },
  paused: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xs },
  flex: { flex: 1, minWidth: 0 },
});
