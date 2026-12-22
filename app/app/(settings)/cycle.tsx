import { Redirect } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { LockIcon, Trash2Icon } from "lucide-react-native";
import { parseISO } from "date-fns";
import CycleCalendar from "@/components/cycle/CycleCalendar";
import { CONCERN_COPY, FLOW_LABELS, STAGE_LABELS, STAGE_NOTES, SYMPTOM_LABELS } from "@/components/cycle/cycleCopy";
import CycleNow from "@/components/cycle/CycleNow";
import LogPeriodSheet from "@/components/cycle/LogPeriodSheet";
import AlertDialog from "@/components/ui/AlertDialog";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Stepper from "@/components/ui/Stepper";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { cycleConcern, cycleLength, cyclePhase, cycleTargetAdjustmentForDay, type PeriodEntry } from "@/lib/body/cycle";
import {
  deleteCycleData,
  deletePeriod,
  logPeriod,
  setAdjustTargetsByPhase,
  setCycleTracking,
  setHidesWaterDays,
  setOffersLighterWorkouts,
  setUsualCycleDays,
  useCycleLog,
} from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import { setMenopauseStage } from "@/lib/db/repositories/profileRepository";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate } from "@/lib/units/temporal";
import { maternityOf, MENOPAUSE_STAGES } from "@/shared/domain";

/** Logged periods shown; older ones still count toward the usual cycle. */
const SHOWN_PERIODS = 12;
const REGULAR = "Regular";

const longDate = (key: string) => formatLocalDate(parseISO(key), { day: "numeric", month: "short", year: "numeric" });
const shortDate = (key: string) => formatLocalDate(parseISO(key), { day: "numeric", month: "short" });

/**
 * YU-05. Opt-in and on this phone only: a weight jump around a period is read
 * as water, Train offers a lighter session, daily targets adapt softly by phase,
 * and the multi-cycle calendar shows estimated ovulation and fertile windows.
 */
export default function CycleScreen() {
  const { color } = useColors();
  const { data } = useProfile();
  const stage = data?.menopauseStage;
  const isPcos = data?.lifestyleConditions?.includes("pcos") ?? false;
  const log = useCycleLog();
  const [now] = useState(() => Date.now());
  const [isLogging, setIsLogging] = useState(false);
  const [editing, setEditing] = useState<PeriodEntry | undefined>(undefined);
  const [isDeleting, setIsDeleting] = useState(false);
  const shownCycleDays = cycleLength(log.periods, stage, log.usualCycleDays);

  if (data && data.sex !== "female") {
    return <Redirect href="/app/(tabs)" />;
  }

  const phase = log.enabled ? cyclePhase(log.periods, now, stage, log.usualCycleDays) : undefined;
  const phaseAdjustment = cycleTargetAdjustmentForDay(log, now, {
    sex: data?.sex,
    menopauseStage: stage,
    maternity: maternityOf(data),
  });
  const concern = log.enabled ? cycleConcern(log.periods, now, stage) : undefined;
  const last = log.periods.at(-1);

  const remove = (period: PeriodEntry) => {
    deletePeriod(period.start);
    Toast.show({
      text: "Period removed",
      action: {
        label: "Undo",
        onPress: () => {
          logPeriod(period);
        },
      },
    });
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          {phase ? <CycleNow phase={phase} isPcos={isPcos} adjustment={phaseAdjustment} /> : null}
          {log.enabled && stage !== "menopause" && log.periods.length > 0 ? (
            <CycleCalendar log={log} stage={stage} isPcos={isPcos} isIrregular={concern === "irregular"} now={now} />
          ) : null}

          {concern ? (
            <Surface style={styles.concern} accessibilityRole="summary">
              <Text weight="800">{CONCERN_COPY[concern].title}</Text>
              <Text variant="subhead" tone="textSecondary">
                {CONCERN_COPY[concern].body}
              </Text>
            </Surface>
          ) : null}

          <ListSection>
            <ListRow
              title="Track my periods"
              subtitle="So water weight isn't mistaken for fat"
              trailing={
                <Switch value={log.enabled} onValueChange={setCycleTracking} accessibilityLabel="Track my periods" />
              }
            />
            {log.enabled && stage !== "menopause" ? (
              <ListRow
                title="Hide weight jumps"
                subtitle="Weigh-ins around your period don't change your plan"
                trailing={
                  <Switch
                    value={log.hidesWaterDays !== false}
                    onValueChange={setHidesWaterDays}
                    accessibilityLabel="Hide weight jumps"
                  />
                }
              />
            ) : null}
            {log.enabled && stage !== "menopause" ? (
              <ListRow
                title="Lighter workouts on period days"
                subtitle="Train offers a lighter session on your first 3 days"
                trailing={
                  <Switch
                    value={log.offersLighterWorkouts !== false}
                    onValueChange={setOffersLighterWorkouts}
                    accessibilityLabel="Lighter workouts on period days"
                  />
                }
              />
            ) : null}
            {log.enabled && stage !== "menopause" && !maternityOf(data) ? (
              <ListRow
                title="Adjust targets by phase"
                subtitle="Extra iron on period days; more water and calories in the luteal phase"
                trailing={
                  <Switch
                    value={log.adjustTargetsByPhase !== false}
                    onValueChange={setAdjustTargetsByPhase}
                    accessibilityLabel="Adjust targets by phase"
                  />
                }
              />
            ) : null}
            <ListRow
              title="Log period"
              subtitle={last ? `Last: ${shortDate(last.start)}` : "Nothing logged yet"}
              onPress={() => {
                setEditing(undefined);
                setIsLogging(true);
              }}
            />
            {log.enabled && stage !== "menopause" ? (
              <ListRow
                title="Usual cycle length"
                subtitle="Used until 2 cycles are logged"
                trailing={
                  <Stepper
                    value={shownCycleDays}
                    label={`${shownCycleDays}d`}
                    min={21}
                    max={90}
                    accessibilityLabel="Usual cycle length in days"
                    onDecrement={() => {
                      setUsualCycleDays(Math.max(21, shownCycleDays - 1));
                    }}
                    onIncrement={() => {
                      setUsualCycleDays(Math.min(90, shownCycleDays + 1));
                    }}
                  />
                }
              />
            ) : null}
          </ListSection>

          <View style={styles.lock}>
            <LockIcon size={18} color={color("textSecondary")} />
            <Text variant="caption" tone="textSecondary" style={styles.flex}>
              Stored only on this phone. Never backed up or sent.
            </Text>
          </View>

          <View style={styles.group}>
            <Text variant="caption" weight="700">
              Life stage
            </Text>
            <SegmentedControl
              options={[REGULAR, ...MENOPAUSE_STAGES.map((s) => STAGE_LABELS[s])]}
              selectedOption={stage ? STAGE_LABELS[stage] : REGULAR}
              onChange={(label) => {
                setMenopauseStage(MENOPAUSE_STAGES.find((s) => STAGE_LABELS[s] === label));
              }}
            />
            {stage ? (
              <Text variant="caption" tone="textSecondary">
                {STAGE_NOTES[stage]}
              </Text>
            ) : null}
          </View>

          {log.periods.length > 0 ? (
            <ListSection title="Logged periods">
              {[...log.periods]
                .reverse()
                .slice(0, SHOWN_PERIODS)
                .map((p) => (
                  <ListRow
                    key={p.start}
                    title={longDate(p.start)}
                    subtitle={[
                      ...(p.flow ? [FLOW_LABELS[p.flow]] : []),
                      ...(p.symptoms ?? []).map((s) => SYMPTOM_LABELS[s]),
                    ].join(" · ")}
                    onPress={() => {
                      setEditing(p);
                      setIsLogging(true);
                    }}
                    trailing={
                      <PressableScale
                        accessibilityRole="button"
                        accessibilityLabel={`Delete the period of ${longDate(p.start)}`}
                        hitSlop={space.md}
                        onPress={() => {
                          remove(p);
                        }}
                      >
                        <Trash2Icon size={18} color={color("textSecondary")} />
                      </PressableScale>
                    }
                  />
                ))}
            </ListSection>
          ) : null}

          {log.enabled || log.periods.length > 0 ? (
            <ListSection>
              <ListRow
                title="Delete cycle data"
                destructive
                chevron={false}
                onPress={() => {
                  setIsDeleting(true);
                }}
              />
            </ListSection>
          ) : null}
        </View>
      </ScreenMainScrollView>

      <LogPeriodSheet
        visible={isLogging}
        initial={editing}
        onClose={() => {
          setIsLogging(false);
          setEditing(undefined);
        }}
      />
      <AlertDialog
        open={isDeleting}
        onOpenChange={setIsDeleting}
        destructive
        title="Delete all cycle data?"
        description="Every logged period and symptom is erased from this phone. This can't be undone."
        confirmText="Delete data"
        onConfirm={() => {
          deleteCycleData();
          haptic.success();
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  concern: { gap: space.xs },
  lock: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.xs },
  flex: { flex: 1, minWidth: 0 },
  group: { gap: space.sm },
});
