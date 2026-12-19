import { useTabScreenBottomInset } from "@/components/tabs/constants";
import { useFocusEffect, useRouter } from "expo-router";
import {
  CameraIcon,
  DumbbellIcon,
  HistoryIcon,
  MicIcon,
  PencilLineIcon,
  ScaleIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import LogWeightModal from "@/components/weight/LogWeightModal";
import WaterQuickLog from "@/components/nutrition/WaterQuickLog";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { getQueuedVoiceWorkouts } from "@/lib/workout/voiceWorkoutStorage";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Action = { key: string; icon: LucideIcon; label: string; subtitle?: string; run: () => void };

/**
 * Everything you can log, in the order people need it: a photo of the plate
 * first, then the other ways to log food, then water, the scale, and training.
 */
export default function AddScreen() {
  const bottomInset = useTabScreenBottomInset();
  const router = useRouter();
  const { color } = useColors();
  const { activeSession, startWorkout, resumeWorkout } = useWorkoutSession();
  const [weighing, setWeighing] = useState(false);
  // Voice logs saved offline wait here.
  const [queuedVoice, setQueuedVoice] = useState(() => getQueuedVoiceWorkouts().length);
  useFocusEffect(
    useCallback(() => {
      setQueuedVoice(getQueuedVoiceWorkouts().length);
    }, [])
  );

  const foodActions: Action[] = [
    {
      key: "describe",
      icon: PencilLineIcon,
      label: "Describe meal",
      run: () => {
        router.push("/app/(add)/manual-meal");
      },
    },
    {
      key: "again",
      icon: HistoryIcon,
      label: "Log again",
      run: () => {
        router.push({ pathname: "/app/(add)/manual-meal", params: { mode: "saved" } });
      },
    },
    {
      key: "quick",
      icon: ZapIcon,
      label: "Quick add",
      run: () => {
        router.push({ pathname: "/app/(add)/manual-meal", params: { mode: "nutrition" } });
      },
    },
  ];

  const workoutActions: Action[] = [
    {
      key: "workout",
      icon: DumbbellIcon,
      label: activeSession ? "Resume workout" : "Start workout",
      run: () => {
        if (activeSession) resumeWorkout();
        else startWorkout(undefined, "Quick workout");
      },
    },
    {
      key: "voice-workout",
      icon: MicIcon,
      label: "Log by voice",
      subtitle:
        queuedVoice > 0 ? `${queuedVoice} queued offline · tap to review` : "Say what you did. We fill in the sets.",
      run: () => {
        router.push("/app/(workout)/voice-log");
      },
    },
  ];

  return (
    <SafeArea testID="screen-tabs-add" edges={["top"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <Title variant="title1" style={styles.title}>
          Add
        </Title>

        <View style={styles.group}>
          <Text variant="overline" tone="textSecondary" style={styles.groupTitle}>
            Food
          </Text>
          <PressableScale
            feedback="light"
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel="Scan food"
            onPress={() => {
              router.push("/app/(add)/camera");
            }}
            style={[styles.scan, { backgroundColor: color("accent") }]}
          >
            <View style={[styles.scanIcon, { backgroundColor: color("onAccent", 0.16) }]}>
              <CameraIcon size={24} strokeWidth={1.75} color={color("onAccent")} />
            </View>
            <View style={styles.scanText}>
              <Text variant="title2" color={color("onAccent")}>
                Scan food
              </Text>
              <Text variant="subhead" color={color("onAccent", 0.8)}>
                Photo, barcode, label, or describe
              </Text>
            </View>
          </PressableScale>
          <ListSection>
            {foodActions.map((action) => (
              <ListRow key={action.key} icon={action.icon} title={action.label} onPress={action.run} />
            ))}
          </ListSection>
        </View>

        <WaterQuickLog />

        <ListSection title="Bodyweight">
          <ListRow
            icon={ScaleIcon}
            title="Log weight"
            onPress={() => {
              setWeighing(true);
            }}
          />
        </ListSection>

        <ListSection title="Workout">
          {workoutActions.map((action) => (
            <ListRow
              key={action.key}
              icon={action.icon}
              title={action.label}
              subtitle={action.subtitle}
              onPress={action.run}
            />
          ))}
        </ListSection>
      </ScrollView>
      <LogWeightModal visible={weighing} setVisible={setWeighing} />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: gutter,
    gap: space["2xl"],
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
