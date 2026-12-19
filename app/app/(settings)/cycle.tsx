import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Trash2Icon } from "lucide-react-native";
import { addDays, parseISO } from "date-fns";

import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { CYCLE_SYMPTOMS, FLOWS, cycleConcern, cycleLength, dayKeyOf, nextPeriodStart, type CycleSymptom, type Flow } from "@/lib/body/cycle";
import { deleteCycleData, deletePeriod, logPeriod, setCycleTracking, useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import { setMenopauseStage } from "@/lib/db/repositories/profileRepository";
import { MENOPAUSE_STAGES } from "@/shared/domain";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate } from "@/lib/units/temporal";

/** Days back a period can be logged from here: a week covers a late entry. */
const DAYS_BACK = 7;
/** Logged periods shown; older ones still count toward the usual cycle. */
const SHOWN_PERIODS = 12;

const FLOW_LABELS: Record<Flow, string> = {
  light: "Light",
  medium: "Medium",
  heavy: "Heavy",
};

const STAGE_LABELS: Record<string, string> = {
  perimenopause: "Perimenopause",
  menopause: "Menopause",
};

const STAGE_GUIDE: Record<string, { title: string; body: string }> = {
  perimenopause: {
    title: "Perimenopause adjustments active",
    body: "Protein floor raised to 1.2 g/kg to protect muscle, meal targets boost calcium (1,100 mg) and vitamin D (20 µg), and 45–90 day cycle gaps are treated as normal transitions without cutting-cycle RED-S alerts.",
  },
  menopause: {
    title: "Menopause adjustments active",
    body: "Protein floor raised to 1.2 g/kg, bone targets prioritize calcium (1,200 mg) and vitamin D (20 µg), post-period iron adjusts to 19 mg, and expected cycle water-day shifts are turned off.",
  },
};

const CONCERN_COPY: Record<string, { title: string; body: string }> = {
  absent: {
    title: "No period for 3 months",
    body: "If your periods have stopped and you're not pregnant, please see a gynaecologist. If you're cutting calories or training hard, ease off: eat a bit more and train a bit less.",
  },
  irregular: {
    title: "Your cycles look irregular",
    body: "Cycles shorter than 24 days, longer than 38, or changing a lot from month to month are common and often harmless, but worth showing a gynaecologist, especially if it's new for you.",
  },
  menopause_year: {
    title: "12 months without a period",
    body: "Going 12 months in a row without bleeding usually marks the transition into menopause. You can switch your life stage to Menopause above, or confirm with your doctor.",
  },
  postmenopausal: {
    title: "Bleeding logged after menopause",
    body: "Any bleeding once menopause is reached should be checked by a gynaecologist promptly, even if it is light.",
  },
};

const SYMPTOM_LABELS: Record<CycleSymptom, string> = {
  cramps: "Cramps",
  bloating: "Bloating",
  cravings: "Cravings",
  headache: "Headache",
  tired: "Tired",
  low_mood: "Low mood",
};

/**
 * Opt-in period log. It stays on this phone and is used for one
 * thing: a weight jump around a period is read as water, not fat, so the
 * plan doesn't react to it. No predictions beyond the next period, no
 * fertility features. Delete cycle data wipes it.
 */
export default function CycleScreen() {
  const { color } = useColors();
  const profile = useProfile();
  const stage = profile.data?.menopauseStage;
  const log = useCycleLog();

  const today = new Date();
  const days = Array.from({ length: DAYS_BACK }, (_, i) => addDays(today, -i));
  const [start, setStart] = useState(dayKeyOf(today));
  const [flow, setFlow] = useState<Flow>("medium");
  const [symptoms, setSymptoms] = useState<CycleSymptom[]>([]);

  const flowLabel = (f: Flow) => FLOW_LABELS[f];
  const dayLabel = (date: Date, i: number) =>
    i === 0 ? "Today" : i === 1 ? "Yesterday" : formatLocalDate(date, { weekday: "short", day: "numeric" });
  const longDate = (key: string) => formatLocalDate(parseISO(key), { day: "numeric", month: "short", year: "numeric" });
  const next = nextPeriodStart(log.periods, stage);
  // Irregular or stopped cycles: adjusted for perimenopause (45–90d transitions) and menopause.
  const concern = log.enabled ? cycleConcern(log.periods, Date.now(), stage) : undefined;
  const stageOptions = [
    "Regular",
    ...MENOPAUSE_STAGES.map((s) => STAGE_LABELS[s] ?? s),
  ];
  const selectedStageLabel = stage ? (STAGE_LABELS[stage] ?? stage) : "Regular";

  const save = () => {
    logPeriod({ start, flow, ...(symptoms.length > 0 ? { symptoms } : {}) });
    haptic.success();
    Toast.show({ text: "Period saved", variant: "success" });
    setSymptoms([]);
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <ScreenMainTitle description="Optional. Log when your period starts, and Ripe won't mistake the water your body holds around it for fat." />

        <ListSection>
          <ListRow
            title="Track my periods"
            subtitle="Stays on this phone. Never sent to Ripe's servers."
            chevron={false}
            trailing={
              <Switch
                value={log.enabled}
                onValueChange={(on) => {
                  setCycleTracking(on);
                }}
                accessibilityLabel="Track my periods"
              />
            }
          />
        </ListSection>

        <View style={styles.stageBox}>
          <Text variant="overline" tone="textSecondary">
            Life stage
          </Text>
          <SegmentedControl
            options={stageOptions}
            selectedOption={selectedStageLabel}
            onChange={(label) => {
              const picked = MENOPAUSE_STAGES.find((s) => STAGE_LABELS[s] === label);
              setMenopauseStage(picked);
              haptic.selection();
            }}
          />
          {stage ? (
            <Surface
              padding="md"
              style={[
                styles.stageNote,
                {
                  borderColor: color("recovery", 0.4),
                  backgroundColor: color("recovery", 0.1),
                },
              ]}
            >
              <Text variant="headline" tone="recovery">
                {STAGE_GUIDE[stage].title}
              </Text>
              <Text variant="subhead" tone="textSecondary">
                {STAGE_GUIDE[stage].body}
              </Text>
            </Surface>
          ) : null}
        </View>

        {concern ? (
          <Surface
            padding="md"
            style={[
              styles.concern,
              {
                borderColor: color("warning", 0.45),
                backgroundColor: color("warning", 0.1),
              },
            ]}
            accessibilityRole="summary"
          >
            <Text variant="headline" tone="warning">
              {CONCERN_COPY[concern].title}
            </Text>
            <Text variant="subhead" tone="textSecondary">
              {CONCERN_COPY[concern].body}
            </Text>
          </Surface>
        ) : null}

        {log.enabled ? (
          <Surface padding="lg" style={styles.form}>
            <Title variant="title2" serif>
              Log a period
            </Title>
            <Text variant="overline" tone="textSecondary">
              It started
            </Text>
            <View style={styles.chips}>
              {days.map((date, i) => {
                const key = dayKeyOf(date);
                return (
                  <Chip
                    key={key}
                    label={dayLabel(date, i)}
                    selected={key === start}
                    selectedTone="recovery"
                    weight="400"
                    accessibilityRole="radio"
                    onPress={() => {
                      setStart(key);
                    }}
                  />
                );
              })}
            </View>

            <Text variant="overline" tone="textSecondary">
              Flow
            </Text>
            <SegmentedControl
              options={FLOWS.map(flowLabel)}
              selectedOption={flowLabel(flow)}
              onChange={(label) => {
                setFlow(FLOWS.find((f) => flowLabel(f) === label) ?? "medium");
              }}
            />

            <Text variant="overline" tone="textSecondary">
              Anything else? (optional)
            </Text>
            <View style={styles.chips}>
              {CYCLE_SYMPTOMS.map((s) => {
                const selected = symptoms.includes(s);
                return (
                  <Chip
                    key={s}
                    label={SYMPTOM_LABELS[s]}
                    selected={selected}
                    selectedTone="recovery"
                    weight="400"
                    onPress={() => {
                      setSymptoms((prev) => (selected ? prev.filter((x) => x !== s) : [...prev, s]));
                    }}
                  />
                );
              })}
            </View>

            <Button onPress={save}>Save</Button>

            {next ? (
              <Surface tone="raised" padding="md">
                <Text variant="subhead" tone="textSecondary">
                  {`Next period expected around ${longDate(dayKeyOf(next))} (your usual cycle: ${cycleLength(log.periods, stage)} days).`}
                </Text>
              </Surface>
            ) : null}
          </Surface>
        ) : null}

        {log.periods.length > 0 ? (
          <View style={styles.history}>
            <Title variant="title2" serif>
              Logged periods
            </Title>
            <ListSection>
              {[...log.periods]
                .reverse()
                .slice(0, SHOWN_PERIODS)
                .map((p) => (
                  <ListRow
                    key={p.start}
                    title={longDate(p.start)}
                    subtitle={[
                      ...(p.flow ? [flowLabel(p.flow)] : []),
                      ...(p.symptoms ?? []).map((s) => SYMPTOM_LABELS[s]),
                    ].join(" · ")}
                    chevron={false}
                    trailing={
                      <PressableScale
                        accessibilityRole="button"
                        accessibilityLabel={`Delete the period of ${longDate(p.start)}`}
                        hitSlop={space.md}
                        onPress={() => {
                          haptic.warning();
                          deletePeriod(p.start);
                        }}
                      >
                        <Trash2Icon size={18} color={color("danger")} />
                      </PressableScale>
                    }
                  />
                ))}
            </ListSection>
          </View>
        ) : null}

        {/* Nothing stored, nothing to delete. */}
        {log.enabled || log.periods.length > 0 ? (
          <View style={styles.delete}>
            <AlertDialog
              trigger={<Button variant="destructive">Delete cycle data</Button>}
              destructive
              title="Delete all cycle data?"
              description="Every logged period and symptom is erased from this phone. This can't be undone."
              onConfirm={() => {
                deleteCycleData();
                haptic.success();
              }}
            />
          </View>
        ) : null}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: space.md,
    marginTop: space["2xl"],
  },
  concern: {
    gap: space.xs,
    marginTop: space.md,
  },
  stageBox: {
    gap: space.sm,
    paddingTop: space.lg,
  },
  stageNote: {
    gap: space.xs,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  history: {
    gap: space.md,
    paddingTop: space["2xl"],
  },
  delete: {
    paddingTop: space["2xl"],
    paddingBottom: space["3xl"],
  },
});
