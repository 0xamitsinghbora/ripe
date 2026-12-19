import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalSheet from "@/components/ui/ModalSheet";
import Stepper from "@/components/ui/Stepper";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { MEAL_TYPE_OPTIONS, mealTypeLabel } from "@/lib/meal/mealTypes";
import { dayOf, wakingDayEnd, wakingDayStart } from "@/lib/progress/streaks";
import { space } from "@/lib/ui/tokens";
import { formatTime } from "@/lib/units/temporal";
import { dayRollover, type MealType } from "@/shared/domain";

const STEP_MS = 15 * 60_000;

type When = { mealType: MealType; createdAt: number };

type Props = {
  visible: boolean;
  when: When;
  onClose: () => void;
  onSave: (when: When) => void;
};

/** Which meal it was, and when on that day. */
export default function MealWhenSheet({ visible, when, onClose, onSave }: Props) {
  return (
    <ModalSheet visible={visible} onClose={onClose} style={styles.sheet}>
      {visible ? <WhenForm when={when} onSave={onSave} /> : null}
    </ModalSheet>
  );
}

function WhenForm({ when, onSave }: Pick<Props, "when" | "onSave">) {
  const rollover = dayRollover(useProfile().data);
  const [mealType, setMealType] = useState(when.mealType);
  const [at, setAt] = useState(when.createdAt);
  const [now] = useState(() => Date.now());
  const day = dayOf(when.createdAt, rollover);
  // It stays on its own day, and can't be eaten later than now.
  const earliest = wakingDayStart(day, rollover);
  const latest = Math.min(now, wakingDayEnd(day, rollover) - 60_000);

  return (
    <>
      <Text variant="title2" accessibilityRole="header">
        Which meal was it?
      </Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {MEAL_TYPE_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={mealTypeLabel(option.value, rollover)}
            selected={option.value === mealType}
            accessibilityRole="radio"
            onPress={() => {
              setMealType(option.value);
            }}
          />
        ))}
      </View>
      <View style={styles.time}>
        <Text weight="700">Time</Text>
        <Stepper
          value={at}
          min={earliest}
          max={latest}
          label={formatTime(at)}
          accessibilityLabel="Time of the meal"
          onDecrement={() => {
            setAt(Math.max(earliest, at - STEP_MS));
          }}
          onIncrement={() => {
            setAt(Math.min(latest, at + STEP_MS));
          }}
        />
      </View>
      <Button
        size="lg"
        onPress={() => {
          onSave({ mealType, createdAt: at });
        }}
      >
        Save
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.lg },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  time: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
});
