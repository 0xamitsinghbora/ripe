import { PortalHost } from "@rn-primitives/portal";
import { ChevronDownIcon, DumbbellIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import RoundButton from "@/components/ui/RoundButton";
import Text from "@/components/ui/Text";
import ToastProvider from "@/components/ui/Toast";
import PlateCalculatorModal from "@/components/workout/equipment/PlateCalculatorModal";
import ExerciseDemoSheet from "@/components/workout/session/ExerciseDemoSheet";
import ExercisePickerModal from "@/components/workout/session/ExercisePickerModal";
import RestTimerBar from "@/components/workout/session/RestTimerBar";
import SwapExerciseModal from "@/components/workout/session/SwapExerciseModal";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { weightInUnit, weightToKg } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { haptic } from "@/lib/ui/haptics";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { currentExercise, exerciseAfter, upNext } from "@/lib/workout/liveSession";
import { PLAN_ROUTINE_PREFIX } from "@/lib/workout/planToday";
import { hasLoggedSets, type WorkoutSession } from "@/lib/workout/sessionTypes";
import type { SwapChoice } from "@/lib/workout/swapCandidates";
import { STARTER_ROUTINE_ID } from "@/lib/workout/useStarterRoutine";
import useKeepSwap from "@/lib/workout/useKeepSwap";
import formatElapsed, { STALE_SESSION_SECONDS } from "@/lib/workout/utils/formatElapsed";
import ExerciseListSheet from "./ExerciseListSheet";
import ExerciseMoreSheet from "./ExerciseMoreSheet";
import LiveExercise from "./LiveExercise";
import RestView from "./RestView";
import SayASet from "./SayASet";

/** Dialogs opened inside the workout's native Modal must render into this host. */
const PORTAL = "workout-modal";

type Open = "list" | "more" | "guide" | "swap" | "plates" | "add" | "finish" | "discard" | null;
type Props = {
  session: WorkoutSession;
  isRestLarge: boolean;
  setSmallRest: (startedAt: number | null) => void;
};

/** TR-06: the workout, one exercise at a time. */
export default function LiveWorkout({ session, isRestLarge, setSmallRest }: Props) {
  const insets = useSafeAreaInsets();
  const { color } = useColors();
  const unit = useWeightUnit();
  const {
    routines,
    restTimer,
    minimizeWorkout,
    finishWorkout,
    cancelWorkout,
    addExercise,
    swapExercise,
    showExercise,
    updateSet,
  } = useWorkoutSession();
  const keepSwap = useKeepSwap();
  const [open, setOpen] = useState<Open>(null);
  /** The bodyweight exercise being done with extra weight. */
  const [weightedId, setWeightedId] = useState<string | null>(null);

  const exercise = currentExercise(session);
  const next = exercise && exerciseAfter(session, exercise.instanceId);
  const after = upNext(session, exercise?.instanceId);
  const openSet = exercise?.sets.find((s) => !s.completed);
  const demo = exercise && {
    exerciseId: exercise.exerciseId,
    exerciseName: exercise.exerciseName,
    weightKg: openSet?.weight ?? exercise.sets.at(-1)?.weight,
  };
  const fromPlan = session.routineId?.startsWith(PLAN_ROUTINE_PREFIX) ?? false;

  const close = () => {
    setOpen(null);
  };
  const finish = () => {
    if (!hasLoggedSets(session)) {
      setOpen("finish");
      return;
    }
    haptic.success();
    finishWorkout();
  };
  const discard = () => {
    haptic.warning();
    cancelWorkout();
  };
  const swap = (choice: SwapChoice, always: boolean) => {
    if (!exercise) return;
    const undoKeep = always ? keepSwap(session.routineId, exercise.exerciseName, choice) : undefined;
    swapExercise(exercise.instanceId, choice, undoKeep);
    close();
  };

  return (
    <View style={[styles.screen, { backgroundColor: color("bg"), paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.side}>
          <RoundButton icon={ChevronDownIcon} label="Make the workout small" onPress={minimizeWorkout} />
        </View>
        <Text variant="headline" weight="800" numeric accessibilityRole="timer">
          {session.durationSeconds > STALE_SESSION_SECONDS ? "Not finished yet" : formatElapsed(session.durationSeconds)}
        </Text>
        <View style={[styles.side, styles.end]}>
          <Button size="sm" variant="secondary" haptics={false} onPress={finish}>
            Finish
          </Button>
        </View>
      </View>

      <KeyboardAwareScrollView
        // Each exercise starts at the top.
        key={exercise?.instanceId}
        bottomOffset={space["4xl"]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space["4xl"] + space["4xl"] }]}
      >
        {exercise ? (
          <>
            <LiveExercise
              exercise={exercise}
              number={session.exercises.indexOf(exercise) + 1}
              count={session.exercises.length}
              next={next}
              withWeight={weightedId === exercise.instanceId}
              onShowAll={() => {
                setOpen("list");
              }}
              onHowTo={() => {
                setOpen("guide");
              }}
              onSwap={() => {
                setOpen("swap");
              }}
              onMore={() => {
                setOpen("more");
              }}
              onNext={() => {
                showExercise(next?.instanceId);
              }}
              onFinish={finish}
              onSetDone={(isLast) => {
                showExercise(isLast && next ? next.instanceId : exercise.instanceId);
              }}
            />
            <SayASet key={exercise.instanceId} exercise={exercise} />
          </>
        ) : (
          <>
            <EmptyState
              icon={DumbbellIcon}
              title="What are you doing first?"
              message="Add an exercise, then log each set as you finish it."
              actionLabel="Add exercise"
              onAction={() => {
                setOpen("add");
              }}
            />
            <Button
              variant="text"
              textProps={{ tone: "danger" }}
              onPress={() => {
                setOpen("discard");
              }}
            >
              Discard workout
            </Button>
          </>
        )}
      </KeyboardAwareScrollView>

      {restTimer.active && !isRestLarge ? (
        <View style={[styles.rest, { bottom: insets.bottom + space.lg }]}>
          <RestTimerBar
            onExpand={() => {
              setSmallRest(null);
            }}
          />
        </View>
      ) : null}
      {isRestLarge && after ? (
        <RestView
          next={after}
          onMinimise={() => {
            setSmallRest(restTimer.startedAt);
          }}
        />
      ) : null}

      <ExerciseListSheet
        visible={open === "list"}
        session={session}
        onClose={close}
        onPick={showExercise}
        onAdd={() => {
          setOpen("add");
        }}
        onDiscard={() => {
          setOpen("discard");
        }}
      />
      {exercise ? (
        <ExerciseMoreSheet
          visible={open === "more"}
          exercise={exercise}
          onClose={close}
          onAddWeight={() => {
            setWeightedId(exercise.instanceId);
          }}
          onPlates={() => {
            setOpen("plates");
          }}
        />
      ) : null}
      <ExerciseDemoSheet
        exercise={open === "guide" && demo ? demo : null}
        onClose={close}
        onSwap={(choice) => {
          swap(choice, false);
        }}
      />
      <SwapExerciseModal
        from={open === "swap" && demo ? demo : null}
        canKeep={fromPlan || routines.some((r) => r.id === session.routineId)}
        noEquipment={session.routineId === STARTER_ROUTINE_ID}
        onClose={close}
        onSwap={swap}
      />
      <ExercisePickerModal visible={open === "add"} onClose={close} onSelect={addExercise} />
      {open === "plates" && exercise && openSet ? (
        <PlateCalculatorModal
          visible
          onClose={close}
          initialWeight={weightInUnit(openSet.weight, unit)}
          unit={unit}
          onApplyWeight={(weight) => {
            updateSet(exercise.instanceId, openSet.id, { weight: weightToKg(weight, unit) });
          }}
        />
      ) : null}

      <AlertDialog
        portalHost={PORTAL}
        open={open === "finish"}
        onOpenChange={(isOpen) => {
          if (!isOpen) close();
        }}
        title="Nothing logged yet"
        description="Log at least one set to save this workout. Finishing now discards it."
        destructive
        cancelText="Keep going"
        confirmText="Discard"
        onConfirm={discard}
      />
      <AlertDialog
        portalHost={PORTAL}
        open={open === "discard"}
        onOpenChange={(isOpen) => {
          if (!isOpen) close();
        }}
        destructive
        title="Discard this workout?"
        description="The sets you logged in it will be lost."
        cancelText="Keep going"
        confirmText="Discard"
        onConfirm={discard}
      />
      <PortalHost name={PORTAL} />
      {/* Toasts of the app sit behind this native Modal. */}
      <ToastProvider />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, paddingVertical: space.sm, gap: space.md },
  side: { flex: 1, flexDirection: "row" },
  end: { justifyContent: "flex-end" },
  body: { paddingHorizontal: gutter, paddingTop: space.sm, gap: space.lg },
  rest: { position: "absolute", start: gutter, end: gutter },
});
