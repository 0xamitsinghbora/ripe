import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { type Href, useRouter } from "expo-router";
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  EllipsisIcon,
  PlaneIcon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
} from "lucide-react-native";

import TravelSheet from "@/components/travel/TravelSheet";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import Popover, { type PopoverOption } from "@/components/ui/Popover";
import PressableScale from "@/components/ui/PressableScale";
import {
  EQUIP_PRESET_LABELS,
  EXPERIENCE_COPY,
  FOCUS_COPY,
  formatWeeklyDaysShort,
} from "@/components/workout/workoutOptions";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { parseWorkoutConstraints } from "@/lib/api/client";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { activeWorkoutKit } from "@/lib/travel/travelMode";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import usePlanRoutines from "@/lib/workout/usePlanRoutines";
import { matchingPreset, normalizeEquipment } from "@/lib/workout/workoutEquipment";
import { parseWorkoutConstraintNote } from "@/shared/planning";
import { EXERCISE_LIBRARY, getExerciseSubstitutes } from "@/shared/planning/exerciseLibrary";
import { evaluateDoubleProgression } from "@/shared/planning/progressionEngine";
import WorkoutSetupModal from "./WorkoutSetupModal";

const GENERATE = "/app/(workout)/generate" as Href;

type SwapTarget = { dayIdx: number; exIdx: number; name: string };

/**
 * The workout plan at the top of the Workout tab, laid out like the Diet
 * tab's plan: its name as the screen title with a ⋯ menu (adjust, settings,
 * travel, regenerate), one line on what it's built for, and notes that
 * change what to do now. Its days are the routine cards below.
 */
export default function WorkoutPlanHeader() {
  const router = useRouter();
  const { color } = useColors();
  const profile = useProfile();
  const data = profile.data;
  const { plan, deload, setsFor } = usePlanRoutines();
  const { workoutHistory } = useWorkoutSession();

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [travelOpen, setTravelOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);
  const [constraintNote, setConstraintNote] = useState("");
  const [constraintFeedback, setConstraintFeedback] = useState<{ summary: string; cues: string[] } | null>(null);
  const [applying, setApplying] = useState(false);

  const kit = activeWorkoutKit(data);
  const equipment = normalizeEquipment(kit.equipment);
  const swapOptions = useMemo(
    () => (swapTarget ? getExerciseSubstitutes(swapTarget.name, equipment, data?.injuries ?? []) : []),
    [swapTarget, equipment, data?.injuries]
  );

  if (!plan?.days.length) return null;

  const focus = data?.trainingFocus ?? "hypertrophy";
  const frequency = data?.weeklyWorkouts ?? "3-5";
  const preset = matchingPreset(equipment);
  const expKey = data?.resistanceTrainingExperience === "none" ? "beginner" : (data?.resistanceTrainingExperience ?? "beginner");
  const details = [
    EXPERIENCE_COPY[expKey].label,
    formatWeeklyDaysShort(frequency),
    ...(kit.equipment
      ? [preset ? EQUIP_PRESET_LABELS[preset] : `${equipment.length} items`]
      : []),
  ];

  /** The next target for a lift from its logged sets, if there are any. */
  const nextFor = (name: string, repRange: string) => {
    const lower = name.toLowerCase();
    const sessions = workoutHistory.flatMap((s) => {
      const match = s.exercises.find((e) => e.exerciseName.toLowerCase() === lower);
      return match
        ? [{
            dateMs: s.startTime,
            sets: match.sets.map((st) => ({ weightKg: st.weight, reps: st.reps, rpe: st.rpe, completed: st.completed })),
          }]
        : [];
    });
    if (sessions.length === 0) return null;
    const lib = EXERCISE_LIBRARY.find((e) => e.name.toLowerCase() === lower);
    const next = evaluateDoubleProgression({
      compound: lib?.compound ?? true,
      primary: lib?.primary ?? ["chest"],
      targetRepRange: repRange,
      sessions,
    });
    return next.nextTargetWeightKg > 0 ? next : null;
  };

  const swap = (picked: { id: string; name: string; cue: string }) => {
    if (!swapTarget) return;
    const days = plan.days.map((d, dIdx) =>
      dIdx === swapTarget.dayIdx
        ? {
            ...d,
            exercises: d.exercises.map((ex, eIdx) =>
              eIdx === swapTarget.exIdx
                ? { ...ex, name: picked.name, notes: picked.cue, exerciseId: picked.id.startsWith("ex-") ? picked.id : undefined }
                : ex
            ),
          }
        : d
    );
    saveActiveWorkoutPlan({ ...plan, days });
    haptic.success();
    setSwapTarget(null);
  };

  const applyConstraint = async () => {
    const note = constraintNote.trim();
    if (!note || applying) return;
    setApplying(true);
    try {
      let parsed = parseWorkoutConstraintNote(note);
      try {
        parsed = await parseWorkoutConstraints({ note });
      } catch {
        // Offline or an outage: keep the on-device reading.
      }
      if (data && (parsed.injuries.length > 0 || parsed.sessionMinutes !== undefined)) {
        updateProfileData({
          ...data,
          injuries: Array.from(new Set([...(data.injuries ?? []), ...parsed.injuries])),
          ...(parsed.sessionMinutes !== undefined ? { workoutSessionMinutes: parsed.sessionMinutes } : {}),
        });
      }
      setConstraintFeedback({ summary: parsed.summary, cues: parsed.formCues });
      setConstraintNote("");
    } finally {
      setApplying(false);
    }
  };

  // The ⋯ menu: what changes how the plan runs, as on the Diet tab.
  const menu: PopoverOption[] = [
    { Icon: ArrowLeftRightIcon, text: "Adjust plan", onPress: () => { setAdjustOpen(true); } },
    { Icon: SlidersHorizontalIcon, text: "Workout settings", onPress: () => { setSettingsOpen(true); } },
    { Icon: PlaneIcon, text: "Travel mode", onPress: () => { setTravelOpen(true); } },
    { Icon: RefreshCwIcon, text: "Regenerate workout", onPress: () => { router.push(GENERATE); } },
  ];

  return (
    <>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text variant="title1" style={styles.flex} numberOfLines={2}>
            {`${plan.days.length}-Day ${FOCUS_COPY[focus].label} Split`}
          </Text>
          <View style={styles.actions}>
            <Popover
              width={220}
              options={menu}
              trigger={
                <PressableScale
                  feedback="light"
                  accessibilityRole="button"
                  accessibilityLabel="More options"
                  style={styles.actionBtn}
                >
                  <EllipsisIcon size={22} strokeWidth={1.75} color={color("text")} />
                </PressableScale>
              }
            />
          </View>
        </View>
        <Text variant="subhead" tone="textSecondary" numberOfLines={1}>
          {details.join(" · ")}
        </Text>
        {/* Only what changes what to lift now. */}
        {deload.deloadRecommended && deload.reason ? (
          <Text variant="subhead" tone="warning">
            {`Recovery Deload Week: ${deload.reason}`}
          </Text>
        ) : null}
        {constraintFeedback ? (
          <Text variant="subhead" tone="textSecondary">
            {constraintFeedback.summary}
          </Text>
        ) : null}
        {/* A mode that's on says so here, as the Diet tab's chips do. */}
        {kit.isTravel ? (
          <View style={styles.chips}>
            <PressableScale
              feedback="selection"
              accessibilityRole="button"
              accessibilityLabel="Travel mode"
              onPress={() => {
                setTravelOpen(true);
              }}
              style={[styles.chip, { backgroundColor: color("accent", 0.12) }]}
            >
              <PlaneIcon size={14} strokeWidth={2.25} color={color("accent")} />
              <Text variant="subhead" weight="600" tone="accent" numberOfLines={1}>
                Travel workout
              </Text>
            </PressableScale>
          </View>
        ) : null}
      </View>

      {/* Adjust: each day's lifts to swap one out, and a note for a sore joint
          or a short day. A swap's choices replace the list in the same sheet. */}
      <ModalSheet
        visible={adjustOpen}
        onClose={() => {
          setAdjustOpen(false);
          setSwapTarget(null);
        }}
        style={styles.sheet}
      >
        {swapTarget ? (
          <>
            <View style={styles.sheetTitle}>
              <PressableScale
                feedback="light"
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => {
                  setSwapTarget(null);
                }}
                style={styles.backBtn}
              >
                <ArrowLeftIcon size={22} strokeWidth={1.75} color={color("text")} />
              </PressableScale>
              <Text variant="title2" style={styles.flex} numberOfLines={2}>
                {`Safe alternatives for ${swapTarget.name}`}
              </Text>
            </View>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetBody}>
              {swapOptions.length === 0 ? (
                <Text variant="subhead" tone="textSecondary">
                  No injury-safe substitutes match your current equipment.
                </Text>
              ) : (
                <ListSection>
                  {swapOptions.map((opt) => (
                    <ListRow
                      key={opt.id}
                      title={opt.name}
                      subtitle={`${opt.equipment.join(", ")} · ${opt.cue}`}
                      onPress={() => {
                        swap(opt);
                      }}
                    />
                  ))}
                </ListSection>
              )}
            </ScrollView>
          </>
        ) : (
          <>
            <Text variant="title2">Adjust plan</Text>
            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={styles.sheetBody}
              keyboardShouldPersistTaps="handled"
            >
              {plan.days.map((day, dayIdx) => (
                <ListSection key={`day-${dayIdx}`} title={day.name}>
                  {day.exercises.map((ex, exIdx) => {
                    const next = nextFor(ex.name, ex.reps);
                    const line = [
                      `${setsFor(ex.sets)} × ${ex.reps}`,
                      `${ex.restSeconds}s rest`,
                      ...(next ? [`${next.nextTargetWeightKg} kg × ${next.nextTargetReps}`] : []),
                    ].join(" · ");
                    return (
                      <ListRow
                        key={`ex-${exIdx}`}
                        title={ex.name}
                        subtitle={line}
                        trailing={<ArrowLeftRightIcon size={16} strokeWidth={2} color={color("accent")} />}
                        onPress={() => {
                          setSwapTarget({ dayIdx, exIdx, name: ex.name });
                        }}
                      />
                    );
                  })}
                </ListSection>
              ))}

              <View style={styles.note}>
                <TextInput
                  label="Anything bothering you today?"
                  value={constraintNote}
                  onChangeText={setConstraintNote}
                  placeholder="e.g. Right shoulder pinches on overhead press, 35 mins today"
                  returnKeyType="done"
                  onSubmitEditing={() => void applyConstraint()}
                  containerStyle={styles.fullWidth}
                />
                <Button
                  variant="secondary"
                  disabled={applying || constraintNote.trim().length === 0}
                  onPress={() => void applyConstraint()}
                >
                  {applying ? "Applying..." : "Apply note"}
                </Button>
                {constraintFeedback ? (
                  <View style={styles.feedback}>
                    <Text variant="subhead" tone="accent">
                      {constraintFeedback.summary}
                    </Text>
                    {constraintFeedback.cues.map((cue) => (
                      <Text key={cue} variant="subhead" tone="textSecondary">
                        • {cue}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>

              {plan.notes ? (
                <Text variant="subhead" tone="textSecondary">
                  {plan.notes}
                </Text>
              ) : null}

            </ScrollView>
          </>
        )}
      </ModalSheet>

      <WorkoutSetupModal
        visible={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
        }}
      />
      <TravelSheet
        visible={travelOpen}
        onClose={() => {
          setTravelOpen(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: space.xs,
    paddingTop: space.xs,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  fullWidth: {
    width: "100%",
  },
  // A bare icon in a 48dp target, its glyph lined up with the gutter.
  actions: {
    flexDirection: "row",
    flexShrink: 0,
    marginEnd: -space.md,
  },
  actionBtn: {
    width: minTouch,
    height: minTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    marginTop: space.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    minHeight: 32,
    borderRadius: radius.full,
  },
  sheet: {
    gap: space.md,
    maxHeight: "88%",
  },
  sheetTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    marginStart: -space.md,
  },
  backBtn: {
    width: minTouch,
    height: minTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetScroll: {
    flexShrink: 1,
  },
  sheetBody: {
    gap: space.lg,
    paddingBottom: space.md,
  },
  note: {
    gap: space.sm,
  },
  feedback: {
    gap: 2,
  },
});
