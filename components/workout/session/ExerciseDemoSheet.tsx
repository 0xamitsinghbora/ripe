import { Image } from "expo-image";
import { PauseIcon, PlayIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { continuousCurve, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { getExerciseDemo } from "@/lib/workout/exerciseDemos";
import { exerciseCues, feelItIn, progression } from "@/lib/workout/exerciseGuide";
import type { SwapChoice } from "@/lib/workout/swapCandidates";
import useSwapOptions from "./useSwapOptions";

/** Long enough to read each position, short enough to read as motion. */
const FRAME_MS = 900;

type Exercise = { exerciseId: string; exerciseName: string; weightKg?: number };

type Props = {
  /** The exercise to show; null closes the sheet. */
  exercise: Exercise | null;
  onClose: () => void;
  /** Offers the easier and harder versions. Left out where nothing can be swapped. */
  onSwap?: (choice: SwapChoice) => void;
};

/** TR-08: how to do an exercise, and the next version up or down. */
export default function ExerciseDemoSheet({ exercise, onClose, onSwap }: Props) {
  // Kept while the sheet slides away, so it doesn't empty first.
  const [shown, setShown] = useState<Exercise | null>(exercise);
  if (exercise && exercise.exerciseId !== shown?.exerciseId) setShown(exercise);

  return (
    <ModalSheet visible={exercise !== null} onClose={onClose}>
      {shown ? <Guide key={shown.exerciseId} exercise={shown} onSwap={onSwap} /> : null}
    </ModalSheet>
  );
}

function Guide({ exercise, onSwap }: { exercise: Exercise; onSwap?: (choice: SwapChoice) => void }) {
  const { color } = useColors();
  const options = { ...useSwapOptions(), weightKg: exercise.weightKg };
  const { exerciseId, exerciseName } = exercise;
  const demo = getExerciseDemo(exerciseId, exerciseName);
  const known = exerciseCues(exerciseId).length > 0 ? exerciseId : exerciseName;
  const cues = exerciseCues(known);
  const feel = feelItIn(known);
  const easier = onSwap && progression(exercise, "easier", options);
  const harder = onSwap && progression(exercise, "harder", options);

  return (
    <>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {demo.frames.length > 0 ? <Demo frames={demo.frames} name={exerciseName} /> : null}
        <Text variant="title2" weight="800" accessibilityRole="header">
          {exerciseName}
        </Text>
        {cues.map((cue, i) => (
          <View key={cue} style={styles.cue}>
            <View style={[styles.number, { backgroundColor: color("accent") }]}>
              <Text variant="caption" weight="800" tone="onAccent" maxFontSizeMultiplier={1.2}>
                {i + 1}
              </Text>
            </View>
            <Text variant="callout" weight="500" style={styles.flex}>
              {cue}
            </Text>
          </View>
        ))}
        {feel ? (
          <Surface padding="md" style={styles.feel}>
            <Text variant="callout">You should feel it in</Text>
            <Text variant="callout" weight="500" tone="textSecondary">
              {feel}
            </Text>
          </Surface>
        ) : null}
        <Button variant="text" onPress={() => void Linking.openURL(demo.videoUrl)}>
          Watch a video
        </Button>
      </ScrollView>
      {onSwap && (easier ?? harder) ? (
        <View style={styles.versions}>
          {easier ? (
            <Button
              variant="secondary"
              accessibilityLabel={`Easier version: ${easier.exerciseName}`}
              onPress={() => {
                onSwap(easier);
              }}
              style={styles.flex}
            >
              Easier version
            </Button>
          ) : null}
          {harder ? (
            <Button
              variant="secondary"
              accessibilityLabel={`Harder version: ${harder.exerciseName}`}
              onPress={() => {
                onSwap(harder);
              }}
              style={styles.flex}
            >
              Harder version
            </Button>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

/** Two photos taking turns: the start and the end of the move. */
function Demo({ frames, name }: { frames: string[]; name: string }) {
  const { color, scheme } = useColors();
  const { tint } = useColorFamily("train");
  const reduceMotion = useReducedMotion();
  const [isPlaying, setIsPlaying] = useState(!reduceMotion);
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);
  const loops = frames.length > 1;
  const Glyph = isPlaying ? PauseIcon : PlayIcon;

  useEffect(() => {
    if (!isPlaying || !loops) return;
    const id = setInterval(() => {
      setFrame((f) => (f + 1) % frames.length);
    }, FRAME_MS);
    return () => {
      clearInterval(id);
    };
  }, [isPlaying, loops, frames.length]);

  // Offline the cues below still explain it.
  if (failed) return null;
  return (
    <View style={[styles.media, continuousCurve, { backgroundColor: tint }]}>
      <View
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Start and end position of ${name}`}
      >
        {frames.map((uri, i) => (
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
      {loops ? (
        <PressableScale
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? "Pause the demo" : "Play the demo"}
          onPress={() => {
            setIsPlaying((on) => !on);
          }}
          style={[styles.pill, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}
        >
          <Glyph size={14} color={color("text")} />
          <Text variant="caption" weight="700">
            {isPlaying ? "Looping" : "Paused"}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  body: { gap: space.md, paddingBottom: space.xs },
  media: { height: 210, borderRadius: radius.lg, overflow: "hidden" },
  pill: {
    position: "absolute",
    start: space.md,
    bottom: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  cue: { flexDirection: "row", gap: space.md },
  number: { width: 24, height: 24, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1, minWidth: 0 },
  feel: { gap: 2 },
  versions: { flexDirection: "row", gap: space.sm },
});
