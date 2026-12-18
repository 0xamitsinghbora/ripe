import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Text from "@/components/ui/Text";
import type { CoachPortraitKey } from "@/lib/coach/persona";
import { getCoachPortrait } from "@/lib/coach/portraits";
import { radius } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  initial: string;
  portrait?: CoachPortraitKey;
  size?: number;
  /** Livelier pulse & aura while the coach is composing an answer or nudging. */
  thinking?: boolean;
};

/** The coach's face: an animated 3D digital-twin portrait, falling back to an initial on ink. */
export default function CoachAvatar({
  initial,
  portrait,
  size = 40,
  thinking = false,
}: Props) {
  const { color } = useColors();
  const [failedKey, setFailedKey] = useState<CoachPortraitKey | null>(null);
  const showPortrait = portrait !== undefined && failedKey !== portrait;

  const breath = useSharedValue(1);
  const sway = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    const cycleMs = thinking ? 900 : 2400;
    breath.value = withRepeat(
      withSequence(
        withTiming(thinking ? 1.055 : 1.032, { duration: cycleMs, easing: Easing.inOut(Easing.sin) }),
        withTiming(1, { duration: cycleMs, easing: Easing.inOut(Easing.sin) })
      ),
      -1
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(1, { duration: cycleMs * 1.15, easing: Easing.inOut(Easing.sin) }),
        withTiming(-1, { duration: cycleMs * 1.15, easing: Easing.inOut(Easing.sin) })
      ),
      -1
    );

    if (thinking) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 850, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 850, easing: Easing.in(Easing.quad) })
        ),
        -1
      );
    } else {
      pulse.value = withTiming(0, { duration: 300 });
    }
  }, [thinking, breath, sway, pulse]);

  const twinMotionStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: breath.value },
      { translateY: -sway.value * (thinking ? 1.5 : 0.8) },
      { rotate: `${sway.value * (thinking ? 1.8 : 1.0)}deg` },
    ],
  }));

  const auraStyle = useAnimatedStyle(() => ({
    opacity: thinking ? 0.25 + pulse.value * 0.45 : 0,
    transform: [{ scale: 1 + pulse.value * 0.08 }],
  }));

  const ringColor = thinking ? color("accent", 0.65) : color("border", 0.8);

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.aura,
          { borderColor: color("accent") },
          auraStyle,
        ]}
      />
      <View
        style={[
          styles.disc,
          { width: size, height: size, backgroundColor: color("surfaceRaised") },
        ]}
      >
        {showPortrait ? (
          <>
            <Animated.View style={[styles.twinLayer, twinMotionStyle]}>
              <Image
                source={getCoachPortrait(portrait)}
                style={styles.image}
                contentFit="cover"
                contentPosition="top"
                cachePolicy="memory-disk"
                transition={150}
                onError={() => {
                  setFailedKey(portrait);
                }}
              />
            </Animated.View>
            <View
              pointerEvents="none"
              style={[styles.ring, { borderColor: ringColor }]}
            />
          </>
        ) : (
          <Text
            variant="headline"
            weight="700"
            style={{ color: color("accent"), fontSize: size * 0.44, lineHeight: size * 0.56 }}
            maxFontSizeMultiplier={1}
          >
            {initial}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  aura: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: radius.full,
    borderWidth: 2,
  },
  disc: {
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  twinLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  image: {
    ...StyleSheet.absoluteFillObject,
  },
  ring: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: radius.full,
    borderWidth: 1.5,
  },
});
