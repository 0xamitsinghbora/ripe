import React, { useEffect, useMemo, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { PlayIcon } from "lucide-react-native";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import useColors from "@/lib/ui/useColors";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import { getExerciseDemo } from "@/lib/workout/exerciseDemos";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";

/** Long enough to read each position, short enough to read as motion. */
const FRAME_MS = 900;

type Props = {
  visible: boolean;
  onClose: () => void;
  exerciseId: string;
  exerciseName: string;
};

export default function ExerciseDemoSheet({
  visible,
  onClose,
  exerciseId,
  exerciseName,
}: Props) {
  const { color } = useColors();
  const demo = useMemo(
    () => getExerciseDemo(exerciseId, exerciseName),
    [exerciseId, exerciseName],
  );
  const cue = useMemo(
    () => EXERCISE_LIBRARY.find((ex) => ex.id === exerciseId)?.cue,
    [exerciseId],
  );
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);

  // Alternate start and end positions only while the sheet is open.
  useEffect(() => {
    if (!visible || demo.frames.length < 2) return;
    const id = setInterval(() => {
      setFrame((f) => (f + 1) % demo.frames.length);
    }, FRAME_MS);
    return () => {
      clearInterval(id);
    };
  }, [visible, demo.frames.length]);

  const showFrames = demo.frames.length > 0 && !failed;

  return (
    <ModalSheet visible={visible} onClose={onClose} style={styles.sheet}>
      <Title variant="body" style={styles.title}>
        {exerciseName}
      </Title>

      {showFrames ? (
        <View
          style={[styles.media, { backgroundColor: color("fill") }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Start and end position of ${exerciseName}`}
        >
          {demo.frames.map((uri, i) => (
            <Image
              key={uri}
              source={{ uri }}
              cachePolicy="disk"
              contentFit="contain"
              transition={0}
              onError={() => {
                setFailed(true);
              }}
              style={[StyleSheet.absoluteFill, { opacity: i === frame ? 1 : 0 }]}
            />
          ))}
        </View>
      ) : null}

      {cue ? (
        <Text variant="body" style={styles.cue}>
          {cue}
        </Text>
      ) : null}

      <PressableScale
        feedback="light"
        scaleTo={0.98}
        accessibilityRole="link"
        style={[styles.videoBtn, { backgroundColor: color("text") }]}
        onPress={() => {
          void Linking.openURL(demo.videoUrl);
        }}
      >
        <PlayIcon size={16} color={color("bg")} fill={color("bg")} />
        <Text variant="body" weight="600" color={color("bg")}>
          Watch a video
        </Text>
      </PressableScale>

      {showFrames ? (
        <Text variant="caption" tone="textSecondary" style={styles.credit}>
          Photos: free-exercise-db (public domain)
        </Text>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: 20,
  },
  title: {
    marginBottom: space.md,
    textAlign: "center",
  },
  media: {
    width: "100%",
    aspectRatio: 4 / 3,
    borderRadius: radius.lg,
    ...continuousCurve,
    overflow: "hidden",
    marginBottom: space.md,
  },
  cue: {
    textAlign: "center",
    marginBottom: space.md,
  },
  videoBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    minHeight: minTouch,
    borderRadius: radius.full,
  },
  credit: {
    textAlign: "center",
    marginTop: space.sm,
  },
});
