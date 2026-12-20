import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import TravelSheet from "@/components/travel/TravelSheet";
import Chip from "@/components/ui/Chip";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Stepper from "@/components/ui/Stepper";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { endPlanPause, pauseKcal, startPlanPause } from "@/lib/plans/pauseActions";
import { restartLabel } from "@/lib/plans/pauseLabel";
import { MAX_PAUSE_DAYS, restartDay, type RestartChoice } from "@/lib/plans/planPause";
import { addLocalDays, dayOf } from "@/lib/progress/streaks";
import { useStreak } from "@/lib/progress/useProgress";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";
import { dayRollover } from "@/shared/domain";
import type { PauseReason } from "@/shared/nutrition/dayTargets";
import { formatInteger } from "@/shared/math";

const REASONS: { key: PauseReason; label: string }[] = [
  { key: "unwell", label: "Unwell" },
  { key: "travelling", label: "Travelling" },
  { key: "festival", label: "Festival" },
  { key: "busy", label: "Busy week" },
  { key: "other", label: "Something else" },
];

const RESTARTS = ["In 3 days", "Monday", "Pick a date"] as const;
type Restart = (typeof RESTARTS)[number];

const kcal = (value: number) => formatInteger(value);

/** DT-05: a break from the plan, with a date it comes back by itself. */
export default function PausePlanScreen() {
  const router = useRouter();
  const { data, targets } = useProfile();
  const streak = useStreak().current;
  const [today] = useState(() => dayOf(Date.now(), dayRollover(data)));
  const [paused] = useState(pauseKcal);
  const [reason, setReason] = useState<PauseReason>("unwell");
  const [restart, setRestart] = useState<Restart>("Monday");
  const [daysAhead, setDaysAhead] = useState(7);
  const [isTravelOpen, setIsTravelOpen] = useState(false);

  const choice: RestartChoice =
    restart === "In 3 days"
      ? { kind: "in_3_days" }
      : restart === "Monday"
        ? { kind: "monday" }
        : { kind: "date", day: addLocalDays(today, daysAhead) };
  const until = restartLabel(restartDay(choice, today), today);
  const eats =
    paused === targets.calories ? `${kcal(paused)} kcal, as now` : `${kcal(targets.calories)} → ${kcal(paused)} kcal`;

  const changes = [
    { label: "Target", value: reason === "unwell" && paused > targets.calories ? `${eats}, to recover` : eats },
    { label: "Reminders", value: "Off" },
    {
      label: "Streak",
      value: streak > 0 ? `Frozen at ${streak} ${streak === 1 ? "day" : "days"}` : "Starts when you're back",
    },
    { label: "Workouts", value: "Skipped, no catch-up" },
  ];

  const pause = () => {
    startPlanPause(reason, choice);
    haptic.success();
    router.back();
    Toast.show({
      text: `Paused until ${until}. You can still log.`,
      action: { label: "Undo", onPress: endPlanPause },
    });
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.stack}>
          <Title size="question" accessibilityRole="header">
            Take a break, keep your progress
          </Title>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {REASONS.map(({ key, label }) => (
              <Chip
                key={key}
                label={label}
                accessibilityRole="radio"
                selected={key === reason}
                onPress={() => {
                  setReason(key);
                }}
              />
            ))}
          </View>
          {reason === "travelling" ? (
            <Chip
              label="Also use simpler meals"
              selected={data?.travel?.active === true}
              onPress={() => {
                setIsTravelOpen(true);
              }}
              style={styles.travel}
            />
          ) : null}
          <Surface padding="lg" style={styles.card}>
            <Text variant="overline" tone="textSecondary">
              While paused
            </Text>
            {changes.map(({ label, value }) => (
              <View key={label} accessible style={styles.row}>
                <Text variant="subhead" weight="600">
                  {label}
                </Text>
                <Text variant="subhead" tone="textSecondary" numeric style={styles.value}>
                  {value}
                </Text>
              </View>
            ))}
          </Surface>
          <View style={styles.restart}>
            <Text variant="caption" weight="700" tone="textSecondary">
              Restart on
            </Text>
            <SegmentedControl
              size="md"
              options={[...RESTARTS]}
              selectedOption={restart}
              onChange={(option) => {
                setRestart(RESTARTS.find((r) => r === option) ?? "Monday");
              }}
            />
            {restart === "Pick a date" ? (
              <View style={styles.date}>
                <Text weight="700" numeric style={styles.dateText}>
                  {formatLocalDate(addLocalDays(today, daysAhead), { weekday: "long", day: "numeric", month: "long" })}
                </Text>
                <Stepper
                  value={daysAhead}
                  min={1}
                  max={MAX_PAUSE_DAYS}
                  accessibilityLabel="Restart date"
                  valueText={formatLocalDate(addLocalDays(today, daysAhead), {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                  onDecrement={() => {
                    setDaysAhead((d) => d - 1);
                  }}
                  onIncrement={() => {
                    setDaysAhead((d) => d + 1);
                  }}
                />
              </View>
            ) : null}
          </View>
        </View>
      </ScreenMainScrollView>
      <ScreenFooter>
        <ScreenFooterButton size="lg" onPress={pause}>
          {`Pause until ${until}`}
        </ScreenFooterButton>
      </ScreenFooter>
      <TravelSheet
        visible={isTravelOpen}
        onClose={() => {
          setIsTravelOpen(false);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg, paddingTop: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  travel: { alignSelf: "flex-start" },
  card: { gap: space.md },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: space.sm },
  value: { flexShrink: 1, textAlign: "right" },
  restart: { gap: space.sm },
  date: { flexDirection: "row", alignItems: "center", gap: space.md, paddingTop: space.xs },
  dateText: { flex: 1, minWidth: 0 },
});
