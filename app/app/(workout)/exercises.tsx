import ExercisesAddButton from "@/components/workout/exercises/ExercisesAddButton";
import ExercisesList from "@/components/workout/exercises/ExercisesList";
import ExercisesSearchBar from "@/components/workout/exercises/ExercisesSearchBar";
import Button from "@/components/workout/ui/Button";
import Title from "@/components/workout/ui/Title";
import getColor from "@/lib/workout/getColor";
import { Href, useRouter } from "expo-router";
import { ChevronLeftIcon } from "lucide-react-native";
import { useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import RTLMirror from "@/components/ui/RTLMirror";
import { useTranslation } from "@/lib/i18n";

export default function WorkoutExercisesScreen() {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const [search, setSearch] = useState("");
  const router = useRouter();

  return (
    <Pressable
      onPress={Keyboard.dismiss}
      accessible={false}
      style={styles.pressable}
    >
      <SafeAreaView
        style={styles.safeAreaView}
        edges={["top", "left", "right"]}
      >
        <View style={styles.container}>
          <View style={styles.titleRow}>
            <Button
              variant="ghost"
              text={false}
              accessibilityLabel={t("common.back")}
              containerStyle={styles.backContainer}
              pressableStyle={styles.backPressable}
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace("/app" as Href);
                }
              }}
            >
              <RTLMirror><ChevronLeftIcon color={getColor("foreground")} /></RTLMirror>
            </Button>
            <Title>{t("workout.exercises")}</Title>
          </View>

          <ExercisesSearchBar search={search} setSearch={setSearch} />
          <ExercisesList search={search} />
          <ExercisesAddButton />
        </View>
      </SafeAreaView>
    </Pressable>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  safeAreaView: {
    paddingTop: 8,
    backgroundColor: getColor("background"),
    flex: 1,
  },
  container: {
    flex: 1,
    position: "relative",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 22,
    paddingLeft: 8,
    paddingRight: 56,
  },
  backContainer: {
    borderRadius: 999,
  },
  backPressable: {
    height: 40,
    width: 40,
    padding: 0,
    borderRadius: 999,
  },
  pressable: {
    flex: 1,
  },
});
