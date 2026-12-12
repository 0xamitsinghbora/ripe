import { Href, useRouter } from "expo-router";
import {
  CalendarDaysIcon,
  DumbbellIcon,
  HistoryIcon,
  PencilLineIcon,
  ScanLineIcon,
  XIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react-native";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import getShadow from "@/lib/ui/getShadow";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { FAB_SIZE, TAB_BAR_PADDING_TOP } from "./constants";

type Props = {
  visible: boolean;
  onClose: () => void;
};

type Action = { key: string; icon: LucideIcon; label: string; run: () => void };

/**
 * Cal AI-style quick actions: a grid of tiles that springs up above the
 * + button, over a dimmed backdrop. The + turns into × in the same spot.
 */
export default function AddMenu({ visible, onClose }: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { color } = useColors();
  const { t } = useTranslation();
  const { activeSession, startWorkout, resumeWorkout } = useWorkoutSession();

  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };

  const actions: Action[] = [
    {
      key: "scan",
      icon: ScanLineIcon,
      label: t("addMenu.scanFood"),
      run: go(() => {
        router.push("/app/(add)/camera");
      }),
    },
    {
      key: "describe",
      icon: PencilLineIcon,
      label: t("addMenu.describeMeal"),
      run: go(() => {
        router.push("/app/(add)/manual-meal");
      }),
    },
    {
      key: "again",
      icon: HistoryIcon,
      label: t("addMenu.logAgain"),
      run: go(() => {
        router.push({ pathname: "/app/(add)/manual-meal", params: { mode: "saved" } });
      }),
    },
    {
      key: "quick",
      icon: ZapIcon,
      label: t("addMenu.quickAdd"),
      run: go(() => {
        router.push({ pathname: "/app/(add)/manual-meal", params: { mode: "quick" } });
      }),
    },
    {
      key: "workout",
      icon: DumbbellIcon,
      label: activeSession ? t("addMenu.resumeWorkout") : t("addMenu.startWorkout"),
      run: go(() => {
        if (activeSession) resumeWorkout();
        else startWorkout(undefined, t("workoutTab.quickWorkout"));
      }),
    },
    {
      key: "plan",
      icon: CalendarDaysIcon,
      label: t("addMenu.mealPlan"),
      run: go(() => {
        router.push("/app/(mealPlan)" as Href);
      }),
    },
  ];

  // The close button sits exactly where the FAB is.
  const fabBottom = insets.bottom + space.sm;

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill}>
        <Pressable
          // Dark enough that the meal list behind doesn't compete with the menu.
          style={[StyleSheet.absoluteFill, { backgroundColor: color("black", 0.6) }]}
          onPress={onClose}
          accessibilityLabel={t("addMenu.close")}
        />
      </Animated.View>

      <View
        pointerEvents="box-none"
        style={[styles.grid, { bottom: fabBottom + TAB_BAR_PADDING_TOP + FAB_SIZE + space.md }]}
      >
        {actions.map((a, i) => (
          <Animated.View
            key={a.key}
            entering={ZoomIn.springify().damping(18).stiffness(260).delay(i * 25)}
            style={styles.cell}
          >
            <PressableScale
              feedback="light"
              accessibilityRole="button"
              accessibilityLabel={a.label}
              onPress={a.run}
              style={[styles.tile, { backgroundColor: color("surfaceRaised") }, getShadow("overlay")]}
            >
              <a.icon size={24} strokeWidth={1.75} color={color("text")} />
              <Text variant="subhead" style={styles.label}>
                {a.label}
              </Text>
            </PressableScale>
          </Animated.View>
        ))}
      </View>

      <View style={[styles.fabSlot, { bottom: fabBottom + TAB_BAR_PADDING_TOP }]}>
        <PressableScale
          onPress={() => {
            haptic.light();
            onClose();
          }}
          accessibilityLabel={t("addMenu.close")}
          style={[styles.fab, { backgroundColor: color("accent") }, getShadow("floating")]}
        >
          <XIcon size={26} strokeWidth={2} color={color("onAccent")} />
        </PressableScale>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  grid: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.md,
  },
  cell: {
    width: "47%",
    flexGrow: 1,
  },
  tile: {
    height: 104,
    borderRadius: radius.lg,
    padding: space.lg,
    justifyContent: "space-between",
  },
  label: {
    fontWeight: "600",
  },
  fabSlot: {
    position: "absolute",
    right: space.lg,
  },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
