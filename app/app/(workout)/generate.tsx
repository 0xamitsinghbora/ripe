import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import SetupGroup from "@/components/plans/SetupGroup";
import DayChips from "@/components/ui/DayChips";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalHeader from "@/components/ui/ModalHeader";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import SegmentedControl from "@/components/ui/SegmentedControl";
import AnswerSheet from "@/components/workout/setup/AnswerSheet";
import EquipmentModal from "@/components/workout/setup/EquipmentModal";
import InjuryPicker from "@/components/workout/setup/InjuryPicker";
import PushupCounter from "@/components/workout/setup/PushupCounter";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { gutter, space } from "@/lib/ui/tokens";
import { avoidSummary, equipmentSummary, levelSummary, PLAN_GOALS } from "@/lib/workout/planSetup";
import useWorkoutSetup from "@/lib/workout/useWorkoutSetup";
import { WORKOUT_SESSION_MINUTES } from "@/shared/domain";

type Editing = "equipment" | "avoid" | "level" | null;

const lengthLabel = (minutes: number) => `${minutes} min`;

/**
 * TR-02: the whole plan setup on one screen, filled in from the profile. The
 * plan is made on the Train tab, so this closes as soon as it starts.
 */
export default function GenerateWorkoutPlanScreen() {
  const router = useRouter();
  const unit = useWeightUnit();
  // "Get stronger", on reaching the goal weight, opens this with a goal picked.
  const { goal: askedGoal } = useLocalSearchParams<{ goal?: string }>();
  const { answers, set, sex, setPushups, pushupLabel, hasPlan, build } = useWorkoutSetup(
    PLAN_GOALS.find((g) => g.key === askedGoal)?.key,
  );
  const [editing, setEditing] = useState<Editing>(null);
  const close = () => {
    setEditing(null);
  };
  const goal = PLAN_GOALS.find((g) => g.key === answers.goal) ?? PLAN_GOALS[0];

  return (
    <ScreenMain edges={["top"]} style={styles.screen}>
      <ModalHeader
        title="Your workout plan"
        onClose={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/app/(tabs)/workout");
        }}
        style={styles.header}
      />
      <ScreenMainScrollView safeAreaProps={{ edges: [] }}>
        <View style={styles.body}>
          <SetupGroup label="Goal">
            <SegmentedControl
              options={PLAN_GOALS.map((g) => g.label)}
              selectedOption={goal.label}
              onChange={(label) => {
                const picked = PLAN_GOALS.find((g) => g.label === label);
                if (picked) set({ goal: picked.key });
              }}
            />
          </SetupGroup>
          <SetupGroup label="Which days?">
            <DayChips
              needsOne
              value={answers.weekdays}
              onChange={(weekdays) => {
                set({ weekdays });
              }}
            />
          </SetupGroup>
          <SetupGroup label="Time per workout">
            <SegmentedControl
              options={WORKOUT_SESSION_MINUTES.map(lengthLabel)}
              selectedOption={lengthLabel(answers.minutes)}
              onChange={(label) => {
                const minutes = WORKOUT_SESSION_MINUTES.find((m) => lengthLabel(m) === label);
                if (minutes) set({ minutes });
              }}
            />
          </SetupGroup>
          <ListSection style={styles.rows}>
            <ListRow
              title="Equipment"
              subtitle={equipmentSummary(answers.equipment, answers.maxDumbbellKg, unit)}
              onPress={() => {
                setEditing("equipment");
              }}
            />
            <ListRow
              title="Avoid"
              subtitle={avoidSummary(answers.injuries)}
              onPress={() => {
                setEditing("avoid");
              }}
            />
            <ListRow
              title="Level"
              subtitle={levelSummary(answers.experience, pushupLabel)}
              onPress={() => {
                setEditing("level");
              }}
            />
          </ListSection>
        </View>
      </ScreenMainScrollView>
      <ScreenFooter>
        <ScreenFooterButton size="lg" onPress={build}>
          {hasPlan ? "Build a new plan" : "Build my plan"}
        </ScreenFooterButton>
      </ScreenFooter>

      <EquipmentModal
        visible={editing === "equipment"}
        kit={answers}
        onClose={close}
        onSave={(kit) => {
          set(kit);
          close();
        }}
      />
      <AnswerSheet
        visible={editing === "avoid"}
        title="Anything that hurts?"
        detail="We'll leave out exercises that stress it and use safer ones."
        onClose={close}
      >
        <InjuryPicker
          value={answers.injuries}
          onChange={(injuries) => {
            set({ injuries });
          }}
        />
      </AnswerSheet>
      <AnswerSheet
        visible={editing === "level"}
        title="How many push-ups can you do?"
        detail="In a row, proper ones, no rest. It sets how hard the plan starts."
        onClose={close}
      >
        <PushupCounter sex={sex} value={answers.pushups} onChange={setPushups} />
      </AnswerSheet>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  header: { paddingHorizontal: gutter, paddingBottom: space.sm },
  body: { paddingHorizontal: gutter, paddingBottom: space["2xl"] },
  rows: { marginTop: space.xl },
});
