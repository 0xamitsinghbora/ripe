import { useTabScreenBottomInset } from "@/components/tabs/constants";
import { useRouter } from "expo-router";
import {
  CameraIcon,
  DumbbellIcon,
  HistoryIcon,
  MicIcon,
  PencilLineIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useTranslation } from "@/lib/i18n";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Action = { key: string; icon: LucideIcon; label: string; run: () => void };

/**
 * Everything you can log, in the order people need it: a photo of the plate
 * first, then the other ways to log food, then training.
 */
export default function AddScreen() {
  const bottomInset = useTabScreenBottomInset();
  const router = useRouter();
  const { color } = useColors();
  const { t } = useTranslation();
  const { activeSession, startWorkout, resumeWorkout } = useWorkoutSession();

  const foodActions: Action[] = [
    {
      key: "describe",
      icon: PencilLineIcon,
      label: t("addMenu.describeMeal"),
      run: () => {
        router.push("/app/(add)/manual-meal");
      },
    },
    {
      key: "again",
      icon: HistoryIcon,
      label: t("addMenu.logAgain"),
      run: () => {
        router.push({ pathname: "/app/(add)/manual-meal", params: { mode: "saved" } });
      },
    },
    {
      key: "quick",
      icon: ZapIcon,
      label: t("addMenu.quickAdd"),
      run: () => {
        router.push({ pathname: "/app/(add)/manual-meal", params: { mode: "quick" } });
      },
    },
  ];

  const workoutActions: Action[] = [
    {
      key: "workout",
      icon: DumbbellIcon,
      label: activeSession ? t("addMenu.resumeWorkout") : t("addMenu.startWorkout"),
      run: () => {
        if (activeSession) resumeWorkout();
        else startWorkout(undefined, t("workoutTab.quickWorkout"));
      },
    },
    {
      key: "voice-workout",
      icon: MicIcon,
      label: t("voiceWorkout.brainDumpBtn"),
      run: () => {
        router.push("/app/(workout)/voice-log");
      },
    },
  ];

  return (
    <SafeArea edges={["top"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <Text variant="title1" style={styles.title}>
          {t("tabs.add")}
        </Text>

        <View style={styles.group}>
          <Text variant="subhead" tone="textSecondary" style={styles.groupTitle}>
            {t("addMenu.food")}
          </Text>
          <PressableScale
            feedback="light"
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel={t("addMenu.scanFood")}
            onPress={() => {
              router.push("/app/(add)/camera");
            }}
            style={[styles.scan, { backgroundColor: color("text") }]}
          >
            <View style={[styles.scanIcon, { backgroundColor: color("bg", 0.14) }]}>
              <CameraIcon size={24} strokeWidth={1.75} color={color("bg")} />
            </View>
            <View style={styles.scanText}>
              <Text variant="title2" color={color("bg")}>
                {t("addMenu.scanFood")}
              </Text>
              <Text variant="subhead" color={color("bg", 0.7)}>
                {t("addMenu.scanFoodSub")}
              </Text>
            </View>
          </PressableScale>
          <ListSection>
            {foodActions.map((action) => (
              <ListRow key={action.key} icon={action.icon} title={action.label} onPress={action.run} />
            ))}
          </ListSection>
        </View>

        <ListSection title={t("addMenu.workout")}>
          {workoutActions.map((action) => (
            <ListRow key={action.key} icon={action.icon} title={action.label} onPress={action.run} />
          ))}
        </ListSection>
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: gutter,
    gap: space.xl,
  },
  title: {
    paddingTop: space.sm,
    marginBottom: -space.sm,
  },
  group: {
    gap: space.sm,
  },
  groupTitle: {
    paddingHorizontal: space.xs,
  },
  scan: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    padding: space.lg,
    minHeight: 96,
    borderRadius: radius.lg,
    ...continuousCurve,
  },
  scanIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
  scanText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
