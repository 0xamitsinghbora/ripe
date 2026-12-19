import { StyleSheet, View } from "react-native";
import FoodDislikePicker from "@/components/mealPlan/FoodDislikePicker";
import { getAllergyOptions } from "@/components/mealPlan/planOptions";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import FullScreenModal from "@/components/ui/FullScreenModal";
import ModalHeader from "@/components/ui/ModalHeader";
import { ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { toggleAllergy } from "@/lib/mealPlan/planSetup";
import type { PlanSetup } from "@/lib/mealPlan/usePlanSetup";
import { gutter, space } from "@/lib/ui/tokens";

type Props = { setup: PlanSetup; visible: boolean; onClose: () => void };

/** Allergies and disliked foods. Every tap is kept, so closing needs no save. */
export default function AvoidFoodsModal({ setup, visible, onClose }: Props) {
  const { answers, change, currentPlan, diet } = setup;
  const planFoods = (currentPlan?.days ?? []).flatMap((day) =>
    day.meals.flatMap((meal) => meal.foods.map((food) => food.name)),
  );

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={onClose}>
      <ModalHeader title="Never give me" onClose={onClose} style={styles.gutter} />
      <ScreenMainScrollView
        scrollViewProps={{ keyboardShouldPersistTaps: "handled" }}
        safeAreaProps={{ edges: ["left", "right"], style: styles.content }}
      >
        <View style={styles.group}>
          <Text variant="headline">Allergies</Text>
          <View style={styles.chips}>
            {getAllergyOptions(diet)
              .filter((option) => option.name !== "none")
              .map((option) => (
                <Chip
                  key={option.name}
                  label={option.label}
                  selected={answers.allergies.includes(option.name)}
                  onPress={() => {
                    change({ allergies: toggleAllergy(answers.allergies, option.name) });
                  }}
                />
              ))}
          </View>
          <TextInput
            value={answers.typedAllergies}
            onChangeText={(typedAllergies) => {
              change({ typedAllergies });
            }}
            accessibilityLabel="Other allergies, separated by commas"
            placeholder="Others: sesame, mustard"
            autoCapitalize="none"
            containerStyle={styles.field}
          />
        </View>
        <View style={styles.group}>
          <Text variant="headline">Foods you don’t like</Text>
          <FoodDislikePicker
            diet={diet}
            planFoods={planFoods}
            selected={answers.dislikes}
            onChange={(dislikes) => {
              change({ dislikes });
            }}
          />
        </View>
      </ScreenMainScrollView>
      <View style={styles.footer}>
        <Button size="lg" onPress={onClose}>
          Done
        </Button>
      </View>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  gutter: { paddingHorizontal: gutter },
  content: { paddingHorizontal: gutter, paddingTop: space.lg, paddingBottom: space["3xl"], gap: space["2xl"] },
  group: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  field: { width: "100%" },
  footer: { paddingHorizontal: gutter, paddingVertical: space.md },
});
