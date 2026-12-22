import { useLocalSearchParams, useRouter } from "expo-router";
import { CopyIcon, DumbbellIcon, EllipsisIcon, PencilIcon, PlayIcon, SlidersHorizontalIcon, Trash2Icon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import EmptyState from "@/components/ui/EmptyState";
import ListSection from "@/components/ui/ListSection";
import ModalHeader from "@/components/ui/ModalHeader";
import Popover, { type PopoverOption } from "@/components/ui/Popover";
import RoundButton from "@/components/ui/RoundButton";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { Toast } from "@/components/ui/Toast";
import PreviewMeta from "@/components/workout/preview/PreviewMeta";
import PreviewRow from "@/components/workout/preview/PreviewRow";
import WarmUpRow from "@/components/workout/preview/WarmUpRow";
import CreateRoutineModal from "@/components/workout/session/CreateRoutineModal";
import ExerciseDemoSheet from "@/components/workout/session/ExerciseDemoSheet";
import ExercisePickerModal from "@/components/workout/session/ExercisePickerModal";
import SwapExerciseModal from "@/components/workout/session/SwapExerciseModal";
import useStartWorkout from "@/components/workout/session/useStartWorkout";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useCycleLog } from "@/lib/body/cycleStore";
import generateId from "@/lib/db/id";
import { useProfile, useWorkoutPlan } from "@/lib/db/hooks";
import { activeWorkoutKit } from "@/lib/travel/travelMode";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { periodDayOf } from "@/lib/workout/periodDay";
import { equipmentSummary, nearestLength } from "@/lib/workout/planSetup";
import { newTemplate } from "@/lib/workout/routineDraft";
import type { RoutineExerciseTemplate, WorkoutRoutine } from "@/lib/workout/sessionTypes";
import { routineMinutes } from "@/lib/workout/warmUp";
import { asTemplate, type SwapChoice } from "@/lib/workout/swapCandidates";
import useKeepSwap from "@/lib/workout/useKeepSwap";
import useRoutineById from "@/lib/workout/useRoutineById";
import { lineWeight } from "@/lib/workout/workoutHighlight";
import { STARTER_MINUTES } from "@/shared/planning/starterWorkout";

/**
 * TR-05: what the workout holds before it starts. Changes here are for today,
 * unless a swap is kept with "Always".
 */
export default function WorkoutPreviewScreen() {
  const router = useRouter();
  const { color } = useColors();
  const params = useLocalSearchParams<{ id?: string; lighter?: string }>();
  const [isLighter, setIsLighter] = useState(params.lighter === "1");
  const profileData = useProfile().data;
  const period = periodDayOf(Date.now(), useCycleLog(), profileData);
  const found = useRoutineById(params.id, isLighter);
  /** A deleted routine stays on screen while the screen closes. */
  const [deleted, setDeleted] = useState<WorkoutRoutine>();
  const { source } = found;
  const routine = found.routine ?? deleted;
  const { workoutHistory, saveRoutine, deleteRoutine } = useWorkoutSession();
  const { start, dialog } = useStartWorkout();
  const keepSwap = useKeepSwap();
  const warmUp = useWorkoutPlan()?.warmUpMinutes ?? 5;
  const kit = activeWorkoutKit(profileData);

  /** Today's changes; null while the routine is as saved. */
  const [edited, setEdited] = useState<RoutineExerciseTemplate[] | null>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/app/(tabs)/workout");
  };

  if (!routine) {
    return (
      <ScreenMain edges={["top", "bottom"]} style={styles.screen}>
        <ModalHeader title="Workout" kind="back" onClose={leave} style={styles.header} />
        <EmptyState
          icon={DumbbellIcon}
          title="This workout is gone"
          message="Your plan or routine changed. Pick another one on Train."
          actionLabel="Back to Train"
          onAction={leave}
        />
      </ScreenMain>
    );
  }

  const exercises = edited ?? routine.exercises;
  const isStarter = source.kind === "starter";
  const swapTo = (index: number, choice: SwapChoice, always: boolean) => {
    const before = exercises;
    const from = exercises[index];
    setEdited(exercises.map((ex, i) => (i === index ? asTemplate(choice, ex) : ex)));
    const undoKeep = always ? keepSwap(routine.id, from.exerciseName, choice) : undefined;
    setSwapIndex(null);
    setOpenIndex(null);
    Toast.show({
      text: `Swapped for ${choice.exerciseName}`,
      variant: "success",
      action: {
        label: "Undo",
        onPress: () => {
          setEdited(before);
          undoKeep?.();
        },
      },
    });
  };

  const duplicate = () => {
    saveRoutine({ ...routine, id: generateId(), title: `${routine.title} copy`, exercises, weekdays: undefined });
  };
  const menu: PopoverOption[] =
    source.kind === "saved"
      ? [
          {
            Icon: PencilIcon,
            text: "Edit routine",
            onPress: () => {
              setIsEditing(true);
            },
          },
          { Icon: CopyIcon, text: "Duplicate", onPress: duplicate },
          {
            Icon: Trash2Icon,
            text: "Delete",
            destructive: true,
            onPress: () => {
              setDeleted(routine);
              leave();
              deleteRoutine(routine.id);
            },
          },
        ]
      : [
          { Icon: CopyIcon, text: "Save as a routine", onPress: duplicate },
          ...(source.kind === "plan"
            ? [
                {
                  Icon: SlidersHorizontalIcon,
                  text: "Change my plan",
                  onPress: () => {
                    router.push("/app/(workout)/generate");
                  },
                },
              ]
            : []),
        ];
  const withWeight = (index: number | null) => {
    const ex = index === null ? undefined : exercises.at(index);
    return ex ? { ...ex, weightKg: lineWeight(ex, workoutHistory) } : null;
  };

  return (
    <ScreenMain edges={["top"]} style={styles.screen}>
      <ModalHeader
        title={routine.title}
        kind="back"
        onClose={leave}
        right={<Popover width={220} options={menu} trigger={<RoundButton icon={EllipsisIcon} label="More options" />} />}
        style={styles.header}
      />
      <ScreenMainScrollView safeAreaProps={{ edges: [] }}>
        <View style={styles.body}>
          <PreviewMeta
            minutes={
              isStarter
                ? STARTER_MINUTES
                : source.kind === "plan" && !isLighter
                  ? nearestLength(kit.sessionMinutes)
                  : routineMinutes(exercises, warmUp)
            }
            exercises={exercises.length}
            place={
              isStarter ? "No equipment" : source.kind === "plan" ? equipmentSummary(kit.equipment ?? [], undefined, "kg") : null
            }
          />
          {source.kind === "plan" && period ? (
            <Chip
              compact
              selected={isLighter}
              label={isLighter ? "Lighter session on" : "Lighter session?"}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isLighter }}
              onPress={() => {
                setEdited(null);
                setIsLighter((prev) => !prev);
              }}
              style={styles.lighterChip}
            />
          ) : null}
          <ListSection>
            <WarmUpRow minutes={warmUp} exercises={exercises} />
          </ListSection>
          {exercises.length > 0 ? (
            <ListSection>
              {exercises.map((ex, index) => (
                <PreviewRow
                  key={`${ex.exerciseId}-${index}`}
                  exercise={ex}
                  onOpen={() => {
                    setOpenIndex(index);
                  }}
                  onSwap={() => {
                    setSwapIndex(index);
                  }}
                />
              ))}
            </ListSection>
          ) : null}
          <Button
            variant="text"
            onPress={() => {
              setIsPicking(true);
            }}
          >
            + Add exercise
          </Button>
        </View>
      </ScreenMainScrollView>
      <ScreenFooter>
        <ScreenFooterButton
          size="lg"
          icon={<PlayIcon size={18} strokeWidth={2.2} color={color("onAccent")} />}
          onPress={() => {
            start({ routine: { ...routine, exercises }, onStarted: leave });
          }}
        >
          Start workout
        </ScreenFooterButton>
      </ScreenFooter>

      {dialog}
      <ExerciseDemoSheet
        exercise={withWeight(openIndex)}
        onClose={() => {
          setOpenIndex(null);
        }}
        onSwap={(choice) => {
          if (openIndex !== null) swapTo(openIndex, choice, false);
        }}
      />
      <SwapExerciseModal
        from={withWeight(swapIndex)}
        canKeep={source.kind === "plan" || source.kind === "saved"}
        noEquipment={isStarter}
        onClose={() => {
          setSwapIndex(null);
        }}
        onSwap={(choice, always) => {
          if (swapIndex !== null) swapTo(swapIndex, choice, always);
        }}
      />
      <ExercisePickerModal
        visible={isPicking}
        onClose={() => {
          setIsPicking(false);
        }}
        onSelect={(ex) => {
          setEdited([...exercises, newTemplate(ex)]);
        }}
      />
      <CreateRoutineModal
        visible={isEditing}
        routine={routine}
        onClose={() => {
          setIsEditing(false);
        }}
        onSave={(saved) => {
          setEdited(null);
          saveRoutine(saved);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  header: { paddingHorizontal: gutter, paddingBottom: space.sm },
  body: { paddingHorizontal: gutter, paddingBottom: space["2xl"], gap: 14 },
  lighterChip: { alignSelf: "flex-start" },
});
