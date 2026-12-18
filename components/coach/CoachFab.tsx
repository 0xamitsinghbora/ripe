import { type Href, usePathname, useRouter } from "expo-router";
import { StyleSheet, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import Text from "@/components/ui/Text";
import { coachPersona } from "@/lib/coach/persona";
import useCoachNudges from "@/lib/coach/nudges";
import { useProfile } from "@/lib/db/hooks";
import { readJson, writeJson } from "@/lib/storage/mmkv";
import getShadow from "@/lib/ui/getShadow";
import { haptic } from "@/lib/ui/haptics";
import { radius, space, spring } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { COACH_FAB_SIZE } from "@/components/tabs/constants";
import CoachAvatar from "./CoachAvatar";

const COACH = "/app/(coach)/coach" as Href;
/** Where the user left it: which side, and how far above its home spot. */
const POSITION_KEY = "coach.fabPosition";
const EDGE = space.lg;

type Position = { side: "left" | "right"; lift: number };

const DEFAULT_POSITION: Position = { side: "right", lift: 0 };

function readPosition(): Position {
  return readJson<Position>(POSITION_KEY, DEFAULT_POSITION);
}

function savePosition(position: Position): void {
  writeJson(POSITION_KEY, position);
}

/**
 * The coach, floating over every tab but the log screen. Drag it anywhere:
 * on release it springs to the nearer side and stays where it was dropped,
 * across launches. The badge counts today's notes; a tap opens them and the chat.
 */
export default function CoachFab({ bottom }: { bottom: number }) {
  const { color } = useColors();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const profile = useProfile();
  const { nudges } = useCoachNudges();

  // Home is bottom-right, above the bar. x runs left (negative) to the left edge,
  // y runs up (negative) to just under the status bar.
  const minX = -(width - COACH_FAB_SIZE - EDGE * 2);
  const minY = -(height - bottom - COACH_FAB_SIZE - insets.top - space.md);
  const saved = readPosition();
  const x = useSharedValue(saved.side === "left" ? minX : 0);
  const y = useSharedValue(Math.max(minY, Math.min(0, -saved.lift)));
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const dragging = useSharedValue(false);
  const pressed = useSharedValue(false);

  const open = () => {
    haptic.light();
    router.push(COACH);
  };

  const pan = Gesture.Pan()
    .minDistance(4)
    .onStart(() => {
      startX.value = x.value;
      startY.value = y.value;
      dragging.value = true;
      scheduleOnRN(haptic.selection);
    })
    .onUpdate((e) => {
      x.value = Math.max(minX, Math.min(0, startX.value + e.translationX));
      y.value = Math.max(minY, Math.min(0, startY.value + e.translationY));
    })
    .onEnd((e) => {
      // Snap to the side it's nearer to, or the one it was flung toward.
      const projected = x.value + e.velocityX * 0.1;
      const left = projected < minX / 2;
      x.value = withSpring(left ? minX : 0, spring.smooth);
      dragging.value = false;
      scheduleOnRN(savePosition, { side: left ? "left" : "right", lift: -y.value });
    })
    .onFinalize(() => {
      dragging.value = false;
    });

  // A tap opens the coach; one gesture owns each touch, so a drag never opens it.
  const tap = Gesture.Tap()
    .maxDistance(8)
    .onBegin(() => {
      pressed.value = true;
    })
    .onEnd((_e, success) => {
      if (success) scheduleOnRN(open);
    })
    .onFinalize(() => {
      pressed.value = false;
    });
  const gesture = Gesture.Exclusive(pan, tap);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { scale: withSpring(dragging.value ? 1.08 : pressed.value ? 0.92 : 1, spring.smooth) },
    ],
  }));

  if (pathname.endsWith("/add")) return null;

  const persona = coachPersona(profile.data);
  const count = nudges.length;

  return (
    <Animated.View pointerEvents="box-none" style={[styles.slot, { bottom }, style]}>
      <GestureDetector gesture={gesture}>
        <Animated.View
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Open ${persona.name}, your ${persona.title}`}
          accessibilityHint={count ? String(count) : undefined}
          onAccessibilityTap={open}
          style={[
            styles.fab,
            getShadow("floating"),
            { borderColor: color("border", 0.8), backgroundColor: color("surfaceRaised") },
          ]}
        >
          <CoachAvatar
            initial={persona.initial}
            portrait={persona.portrait}
            size={COACH_FAB_SIZE - 4}
            thinking={count > 0}
          />
          {count > 0 ? (
            <Animated.View
              entering={ZoomIn.springify()}
              style={[styles.badge, { backgroundColor: color("accent"), borderColor: color("bg") }]}
            >
              <Text variant="caption" weight="700" numeric style={{ color: color("onAccent") }} maxFontSizeMultiplier={1}>
                {count > 9 ? "9+" : count}
              </Text>
            </Animated.View>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: "absolute",
    right: EDGE,
  },
  fab: {
    width: COACH_FAB_SIZE,
    height: COACH_FAB_SIZE,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
