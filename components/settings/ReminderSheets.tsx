import { ScrollView, StyleSheet } from "react-native";
import SingleSelectSection from "@/components/settings/SingleSelectSection";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import Stepper from "@/components/ui/Stepper";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { updateNotificationSettings, useNotificationSettings } from "@/lib/notifications/notifications";
import type { MealSlot, NudgeTone } from "@/lib/notifications/planner";
import { clockTime } from "@/lib/units/clockTime";

const STEP_MINUTES = 30;
const DAY_MINUTES = 24 * 60;
const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner"];

const TONES: { id: NudgeTone; title: string; subtitle: string }[] = [
  { id: "balanced", title: "Focus coach", subtitle: "Ties reminders to your own reasons, without guilt" },
  { id: "gentle", title: "Gentle", subtitle: "Calm, low-pressure check-ins" },
  { id: "direct", title: "Direct", subtitle: "Straight talk when you miss a day" },
];

export const toneName = (tone: NudgeTone) => TONES.find((t) => t.id === tone)?.title ?? TONES[0].title;

function TimeStepper({ label, minutes, onChange }: { label: string; minutes: number; onChange: (m: number) => void }) {
  const step = (dir: 1 | -1) => {
    onChange((minutes + dir * STEP_MINUTES + DAY_MINUTES) % DAY_MINUTES);
  };
  return (
    <Stepper
      value={minutes}
      label={clockTime(minutes)}
      accessibilityLabel={label}
      onDecrement={() => {
        step(-1);
      }}
      onIncrement={() => {
        step(1);
      }}
    />
  );
}

export type ReminderSheet = "meals" | "prep" | "quiet" | "tone";

const TITLES: Record<ReminderSheet, string> = {
  meals: "Meal reminders",
  prep: "Prep for tomorrow",
  quiet: "Quiet hours",
  tone: "How they sound",
};

type Props = { sheet: ReminderSheet | null; rollover: number; onClose: () => void };

/** The details behind a row on Reminders. Every change saves at once. */
export default function ReminderSheets({ sheet, rollover, onClose }: Props) {
  const settings = useNotificationSettings();
  const { quietHours } = settings;
  return (
    <ModalSheet visible={sheet !== null} onClose={onClose}>
      {sheet ? (
        <Text variant="title2" accessibilityRole="header">
          {TITLES[sheet]}
        </Text>
      ) : null}
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {sheet === "meals" ? (
          <ListSection>
            {SLOTS.flatMap((slot) => {
              const name = mealTypeLabel(slot, rollover);
              const isOn = settings.mealSlots[slot];
              return [
                <ListRow
                  key={slot}
                  title={name}
                  trailing={
                    <Switch
                      value={isOn}
                      accessibilityLabel={name}
                      onValueChange={(on) => {
                        updateNotificationSettings({ mealSlots: { ...settings.mealSlots, [slot]: on } });
                      }}
                    />
                  }
                />,
                isOn ? (
                  <ListRow
                    key={`${slot}-time`}
                    title="Time"
                    trailing={
                      <TimeStepper
                        label={`${name} time`}
                        minutes={settings.slotTimes[slot]}
                        onChange={(m) => {
                          updateNotificationSettings({ slotTimes: { ...settings.slotTimes, [slot]: m } });
                        }}
                      />
                    }
                  />
                ) : null,
              ];
            })}
          </ListSection>
        ) : null}
        {sheet === "prep" ? (
          <ListSection footer="The evening before: what to soak, ferment or set.">
            <ListRow
              title="Time"
              trailing={
                <TimeStepper
                  label="Prep reminder time"
                  minutes={settings.prepTime}
                  onChange={(prepTime) => {
                    updateNotificationSettings({ prepTime });
                  }}
                />
              }
            />
          </ListSection>
        ) : null}
        {sheet === "quiet" ? (
          <ListSection footer="Only fasting times you set yourself still come through.">
            <ListRow
              title="Quiet hours"
              trailing={
                <Switch
                  value={quietHours.enabled}
                  accessibilityLabel="Quiet hours"
                  onValueChange={(enabled) => {
                    updateNotificationSettings({ quietHours: { ...quietHours, enabled } });
                  }}
                />
              }
            />
            {quietHours.enabled ? (
              <ListRow
                title="From"
                trailing={
                  <TimeStepper
                    label="Quiet from"
                    minutes={quietHours.start}
                    onChange={(start) => {
                      updateNotificationSettings({ quietHours: { ...quietHours, start } });
                    }}
                  />
                }
              />
            ) : null}
            {quietHours.enabled ? (
              <ListRow
                title="To"
                trailing={
                  <TimeStepper
                    label="Quiet until"
                    minutes={quietHours.end}
                    onChange={(end) => {
                      updateNotificationSettings({ quietHours: { ...quietHours, end } });
                    }}
                  />
                }
              />
            ) : null}
          </ListSection>
        ) : null}
        {sheet === "tone" ? (
          <SingleSelectSection
            options={TONES}
            selected={settings.nudgeTone}
            onSelect={(nudgeTone) => {
              updateNotificationSettings({ nudgeTone });
            }}
          />
        ) : null}
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
});
