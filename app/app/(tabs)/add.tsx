import { Href, useRouter } from "expo-router";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  DumbbellIcon,
  HistoryIcon,
  MicIcon,
  PencilLineIcon,
  ScanLineIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import RTLMirror from "@/components/ui/RTLMirror";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useTranslation } from "@/lib/i18n";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Action = { key: string; icon: LucideIcon; label: string; run: () => void };

export default function AddScreen() {
  const router = useRouter();
  const { color } = useColors();
  const { t } = useTranslation();
  const { activeSession, startWorkout, resumeWorkout } = useWorkoutSession();

  const scanAction: Action = {
    key: "scan",
    icon: ScanLineIcon,
    label: t("addMenu.scanFood"),
    run: () => {
      router.push("/app/(add)/camera");
    },
  };

  const mealShortcuts: Action[] = [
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
  ];

  const secondaryActions: Action[] = [
    {
      key: "quick",
      icon: ZapIcon,
      label: t("addMenu.quickAdd"),
      run: () => {
        router.push({ pathname: "/app/(add)/manual-meal", params: { mode: "quick" } });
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
      key: "plan",
      icon: CalendarDaysIcon,
      label: t("addMenu.mealPlan"),
      run: () => {
        router.push("/app/(mealPlan)" as Href);
      },
    },
  ];

  return (
    <SafeArea edges={["top", "left", "right"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text variant="title1" style={styles.title}>
          {t("tabs.add")}
        </Text>

        <PressableScale
          feedback="light"
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={scanAction.label}
          onPress={scanAction.run}
          style={[styles.hero, { backgroundColor: color("text") }]}
        >
          <View style={styles.heroTop}>
            <ScanLineIcon size={28} strokeWidth={1.75} color={color("bg")} />
            <RTLMirror>
              <ArrowRightIcon size={20} strokeWidth={1.75} color={color("bg")} />
            </RTLMirror>
          </View>
          <Text variant="title2" color={color("bg")}>
            {scanAction.label}
          </Text>
        </PressableScale>

        <View style={styles.pair}>
          {mealShortcuts.map((action) => (
            <View key={action.key} style={styles.cell}>
              <PressableScale
                feedback="light"
                accessibilityRole="button"
                accessibilityLabel={action.label}
                onPress={action.run}
                style={styles.cellPressable}
              >
                <Surface style={styles.tile}>
                  <action.icon
                    size={22}
                    strokeWidth={1.75}
                    color={action.key === "describe" ? color("accent") : color("text")}
                  />
                  <Text variant="headline">
                    {action.label}
                  </Text>
                </Surface>
              </PressableScale>
            </View>
          ))}
        </View>

        <ListSection>
          {secondaryActions.map((action) => (
            <ListRow
              key={action.key}
              icon={action.icon}
              title={action.label}
              onPress={action.run}
            />
          ))}
        </ListSection>
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: gutter,
    paddingBottom: space["2xl"],
    gap: space.md,
  },
  title: {
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  hero: {
    minHeight: 140,
    borderRadius: radius.lg,
    padding: space.xl,
    justifyContent: "space-between",
    gap: space.xl,
    ...continuousCurve,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pair: {
    flexDirection: "row",
    gap: space.md,
  },
  cell: {
    flex: 1,
    minWidth: 0,
  },
  cellPressable: {
    flex: 1,
  },
  tile: {
    flex: 1,
    minHeight: 104,
    justifyContent: "space-between",
    gap: space.md,
  },
});
