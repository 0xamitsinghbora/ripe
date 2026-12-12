import ExercisesAddButton from "@/components/workout/exercises/ExercisesAddButton";
import ExercisesList from "@/components/workout/exercises/ExercisesList";
import ExercisesSearchBar from "@/components/workout/exercises/ExercisesSearchBar";
import SafeArea from "@/components/ui/SafeArea";
import { space } from "@/lib/ui/tokens";
import { useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";

export default function WorkoutExercisesScreen() {
  const [search, setSearch] = useState("");

  return (
    <Pressable
      onPress={Keyboard.dismiss}
      accessible={false}
      style={styles.pressable}
    >
      <SafeArea style={styles.safeArea} edges={["left", "right"]}>
        <View style={styles.container}>
          <ExercisesSearchBar search={search} setSearch={setSearch} />
          <ExercisesList search={search} />
          <ExercisesAddButton />
        </View>
      </SafeArea>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    paddingTop: space.sm,
    paddingHorizontal: 0,
  },
  container: {
    flex: 1,
    position: "relative",
  },
  pressable: {
    flex: 1,
  },
});
