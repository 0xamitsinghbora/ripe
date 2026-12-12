import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Trash2Icon } from "lucide-react-native";
import { addDays, parseISO } from "date-fns";

import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { CYCLE_SYMPTOMS, FLOWS, cycleConcern, cycleLength, dayKeyOf, nextPeriodStart, type CycleSymptom, type Flow } from "@/lib/body/cycle";
import { deleteCycleData, deletePeriod, logPeriod, setCycleTracking, useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import { setMenopauseStage } from "@/lib/db/repositories/profileRepository";
import { MENOPAUSE_STAGES } from "@/shared/domain";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate } from "@/lib/units/temporal";

/** Days back a period can be logged from here: a week covers a late entry. */
const DAYS_BACK = 7;
/** Logged periods shown; older ones still count toward the usual cycle. */
const SHOWN_PERIODS = 12;

/**
 * Opt-in period log (ISS-031). It stays on this phone and is used for one
 * thing: a weight jump around a period is read as water, not fat, so the
 * plan doesn't react to it. No predictions beyond the next period, no
 * fertility features. Delete cycle data wipes it.
 */
export default function CycleScreen() {
  const { t } = useTranslation();
  const { color } = useColors();
  const profile = useProfile();
  const stage = profile.data?.menopauseStage;
  const log = useCycleLog();

  const today = new Date();
  const days = Array.from({ length: DAYS_BACK }, (_, i) => addDays(today, -i));
  const [start, setStart] = useState(dayKeyOf(today));
  const [flow, setFlow] = useState<Flow>("medium");
  const [symptoms, setSymptoms] = useState<CycleSymptom[]>([]);

  const flowLabel = (f: Flow) => t(`cycle.flow.${f}`);
  const dayLabel = (date: Date, i: number) =>
    i === 0 ? t("cycle.today") : i === 1 ? t("cycle.yesterday") : formatLocalDate(date, { weekday: "short", day: "numeric" });
  const longDate = (key: string) => formatLocalDate(parseISO(key), { day: "numeric", month: "short", year: "numeric" });
  const next = nextPeriodStart(log.periods, stage);
  // Irregular or stopped cycles: adjusted for perimenopause (45–90d transitions) and menopause (ISS-031).
  const concern = log.enabled ? cycleConcern(log.periods, Date.now(), stage) : undefined;
  const stageOptions = [
    t("cycle.stage.regular"),
    ...MENOPAUSE_STAGES.map((s) => t(`cycle.stage.${s}`)),
  ];
  const selectedStageLabel = stage ? t(`cycle.stage.${stage}`) : t("cycle.stage.regular");

  const save = () => {
    logPeriod({ start, flow, ...(symptoms.length > 0 ? { symptoms } : {}) });
    haptic.success();
    Toast.show({ text: t("cycle.saved"), variant: "success" });
    setSymptoms([]);
  };

  const chip = (selected: boolean) => [
    styles.chip,
    { backgroundColor: selected ? color("accent") : color("fill") },
  ];

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <ScreenMainTitle description={t("cycle.description")} />

        <ListSection>
          <ListRow
            title={t("cycle.track")}
            subtitle={t("cycle.privacy")}
            chevron={false}
            trailing={
              <Switch
                value={log.enabled}
                onValueChange={(on) => {
                  setCycleTracking(on);
                }}
                accessibilityLabel={t("cycle.track")}
              />
            }
          />
        </ListSection>

        <View style={styles.stageBox}>
          <Text variant="subhead" weight="600" tone="textSecondary">
            {t("cycle.stageTitle")}
          </Text>
          <SegmentedControl
            options={stageOptions}
            selectedOption={selectedStageLabel}
            onChange={(label) => {
              const picked = MENOPAUSE_STAGES.find((s) => t(`cycle.stage.${s}`) === label);
              setMenopauseStage(picked);
              haptic.selection();
            }}
          />
          {stage ? (
            <Surface padding="md" style={styles.stageNote}>
              <Text variant="headline">{t(`cycle.stageGuide.${stage}.title`)}</Text>
              <Text variant="subhead" tone="textSecondary">
                {t(`cycle.stageGuide.${stage}.body`)}
              </Text>
            </Surface>
          ) : null}
        </View>

        {concern ? (
          <Surface padding="md" style={styles.concern} accessibilityRole="summary">
            <Text variant="headline">{t(`cycle.concern.${concern}.title`)}</Text>
            <Text variant="subhead" tone="textSecondary">
              {t(`cycle.concern.${concern}.body`)}
            </Text>
          </Surface>
        ) : null}

        {log.enabled ? (
          <View style={styles.form}>
            <Text variant="title2">{t("cycle.logTitle")}</Text>
            <Text variant="subhead" tone="textSecondary">
              {t("cycle.startedOn")}
            </Text>
            <View style={styles.chips}>
              {days.map((date, i) => {
                const key = dayKeyOf(date);
                const selected = key === start;
                return (
                  <PressableScale
                    key={key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => {
                      setStart(key);
                    }}
                    style={chip(selected)}
                  >
                    <Text variant="subhead" tone={selected ? "onAccent" : "text"}>
                      {dayLabel(date, i)}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <Text variant="subhead" tone="textSecondary">
              {t("cycle.flowTitle")}
            </Text>
            <SegmentedControl
              options={FLOWS.map(flowLabel)}
              selectedOption={flowLabel(flow)}
              onChange={(label) => {
                setFlow(FLOWS.find((f) => flowLabel(f) === label) ?? "medium");
              }}
            />

            <Text variant="subhead" tone="textSecondary">
              {t("cycle.symptomsTitle")}
            </Text>
            <View style={styles.chips}>
              {CYCLE_SYMPTOMS.map((s) => {
                const selected = symptoms.includes(s);
                return (
                  <PressableScale
                    key={s}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    onPress={() => {
                      setSymptoms((prev) => (selected ? prev.filter((x) => x !== s) : [...prev, s]));
                    }}
                    style={chip(selected)}
                  >
                    <Text variant="subhead" tone={selected ? "onAccent" : "text"}>
                      {t(`cycle.symptom.${s}`)}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <Button onPress={save}>{t("cycle.save")}</Button>

            {next ? (
              <Text variant="subhead" tone="textSecondary">
                {t("cycle.next", { date: longDate(dayKeyOf(next)), days: cycleLength(log.periods, stage) })}
              </Text>
            ) : null}
          </View>
        ) : null}

        {log.periods.length > 0 ? (
          <View style={styles.history}>
            <Text variant="title2">{t("cycle.history")}</Text>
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
                      ...(p.symptoms ?? []).map((s) => t(`cycle.symptom.${s}`)),
                    ].join(" · ")}
                    chevron={false}
                    trailing={
                      <PressableScale
                        accessibilityRole="button"
                        accessibilityLabel={t("cycle.deleteOne", { date: longDate(p.start) })}
                        hitSlop={12}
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
              trigger={<Button variant="destructive">{t("cycle.deleteAll")}</Button>}
              destructive
              title={t("cycle.deleteAllTitle")}
              description={t("cycle.deleteAllBody")}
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
    paddingTop: space.xl,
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
  chip: {
    minHeight: minTouch,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: "center",
    borderRadius: radius.full,
  },
  history: {
    gap: space.md,
    paddingTop: space.xl,
  },
  delete: {
    paddingTop: space.xl,
    paddingBottom: space["2xl"],
  },
});
