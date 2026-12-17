import Button from "@/components/ui/Button";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import LogWeightModal from "@/components/weight/LogWeightModal";
import { useAllMeals, useProfile } from "@/lib/db/hooks";
import {
  applyAdaptationTargets,
  applyPlanUpdate,
  declineTape,
  dismissPlanNotice,
  skipLook,
  snoozeWeighIn,
} from "@/lib/db/repositories/profileRepository";
import { narrateCheckIn, readCachedCheckInNarrative } from "@/lib/api/client";
import { formatCheckInFallbackNarrative } from "@/lib/nutrition/checkIn";
import useCheckIn from "@/lib/nutrition/useCheckIn";
import { space } from "@/lib/ui/tokens";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import { WEEK_MS } from "@/shared/math";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  enableNotifications,
  hasAskedForNotifications,
  markAskedForNotifications,
} from "@/lib/notifications/notifications";
import { StyleSheet, View } from "react-native";
import { PLAN_PHASE_LABELS } from "@/lib/nutrition/planPhaseLabels";

type CardContent = {
  title: string;
  lines: string[];
  action: string;
  onAction: () => void;
  onSkip?: () => void;
  /** The secondary button's label, when it isn't "Not now". */
  skipLabel?: string;
};

const CHECKIN_TITLES: Record<string, string> = {
  extended: "A little more to go",
  update: "Your plan was updated",
  phase: "You've finished this step",
  goal: "You reached your goal!",
  stopped: "Fat loss stopped: your weight is low",
  ahead: "You're ahead of plan!",
  calibrated: "Your plan now uses your real weight",
};

/** Keeps the plan up to date, says what changed, and asks for what it needs. */
export default function HomeCheckIn() {
  const profile = useProfile();
  const { planNotice: notice, data, hasDeclinedTape } = profile;
  const router = useRouter();
  const { planUpdate, adaptationUpdate, insufficientCheckIn, askForWeight, calibrationLeft, wantsTape } = useCheckIn();
  const [isLogging, setIsLogging] = useState(false);
  const [narrated, setNarrated] = useState<{ key: string; text: string } | null>(null);
  const hasLogged = useAllMeals().some((m) => m.status === "done");
  // Asked after the first logged meal, when a reminder clearly means something.
  const [asksReminders, setAsksReminders] = useState(() => !hasAskedForNotifications());

  useEffect(() => {
    if (planUpdate) {
      applyPlanUpdate(planUpdate);
    } else if (adaptationUpdate) {
      applyAdaptationTargets(adaptationUpdate.targets);
    }
  }, [planUpdate, adaptationUpdate]);

  const activeSummary = notice?.summary ?? insufficientCheckIn;
  const noticeKey = activeSummary
    ? `${notice?.kind ?? activeSummary.status}:${activeSummary.new_tdee}:${activeSummary.new_daily_targets.kcal}`
    : null;

  useEffect(() => {
    if (!activeSummary || notice?.narrative || !noticeKey) return;
    if (narrated?.key === noticeKey) return;
    const cached = readCachedCheckInNarrative(activeSummary);
    if (cached) {
      setNarrated({ key: noticeKey, text: cached });
      return;
    }
    let active = true;
    void narrateCheckIn({ summary: activeSummary })
      .then((res) => {
        if (active && res.narrative.trim()) setNarrated({ key: noticeKey, text: res.narrative.trim() });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeSummary, narrated?.key, notice?.narrative, noticeKey]);

  const logModal = <LogWeightModal visible={isLogging} setVisible={setIsLogging} />;

  let card: CardContent | undefined;
  if (notice) {
    const system = data?.measurementSystem;
    const { fromArrival, toArrival } = notice;
    const moved = fromArrival !== undefined && toArrival !== undefined;
    const isAhead = moved && toArrival < fromArrival;
    const date = (ms: number) => formatLocalDate(ms, { day: "numeric", month: "short", year: "numeric" });
    const weeksSooner = moved ? Math.round((fromArrival - toArrival) / WEEK_MS) : 0;
    const { checkpoint } = notice;
    // A passed checkpoint heads a routine update; a finished step keeps its own title.
    const isCheckpointTitle = checkpoint !== undefined && notice.kind === "update" && !isAhead && !notice.calibrated;
    card = {
      title: isAhead
        ? "You're ahead of plan!"
        : notice.calibrated
          ? "Your plan now uses your real weight"
          : isCheckpointTitle
            ? `Checkpoint ${checkpoint.number} reached!`
            : (CHECKIN_TITLES[notice.kind] ?? notice.kind),
      lines: [
        ...(checkpoint ? [`${checkpoint.number} of ${checkpoint.total} checkpoints done. Keep going.`] : []),
        ...(isAhead ? [weeksSooner === 1 ? "Great work. You'll get there a week sooner." : `Great work. You'll get there ${weeksSooner} weeks sooner.`] : []),
        ...(moved ? [`Goal date: ${date(fromArrival)} → ${date(toArrival)}`] : []),
        ...(notice.nextPlan
          ? [`Next: ${PLAN_PHASE_LABELS[notice.nextPlan]}`]
          : []),
        notice.goalWeight === undefined
          ? formatWeight(notice.weight, system)
          : `${formatWeight(notice.weight, system)} → ${formatWeight(notice.goalWeight, system)}`,
        `${notice.fromKcal} → ${notice.toKcal} kcal`,
        ...(notice.summary
          ? [
              notice.narrative ??
                (narrated?.key === noticeKey ? narrated.text : formatCheckInFallbackNarrative(notice.summary)),
            ]
          : notice.isMeasured
            ? ["Adjusted to how your weight changed."]
            : []),
        ...(notice.hitCalorieFloor ? ["You're at your safe calorie floor — consider a 1-week diet break or adding +2,000 daily steps instead of cutting food further."] : []),
      ],
      action: "Done",
      onAction: dismissPlanNotice,
    };
  } else if (data?.asksLook) {
    card = {
      title: "Which body looks like yours now?",
      lines: ["One tap keeps your goal right."],
      action: "Show pictures",
      onAction: () => {
        router.navigate("/app/(settings)/look");
      },
      onSkip: skipLook,
    };
  } else if (askForWeight) {
    const isCalibrating = calibrationLeft > 0;
    card = {
      title: isCalibrating ? "Lock in your goal date" : "How much do you weigh today?",
      lines: [
        isCalibrating
          ? calibrationLeft === 1 ? "1 more weigh-in this week turns your estimate into a real date." : `${calibrationLeft} more weigh-ins this week turn your estimate into a real date.`
          : "A few weigh-ins a week keep your calories accurate.",
      ],
      action: "Log bodyweight",
      onAction: () => {
        setIsLogging(true);
      },
      onSkip: snoozeWeighIn,
    };
  } else if (insufficientCheckIn) {
    const needsWeight =
      insufficientCheckIn.status === "insufficient_data" &&
      (insufficientCheckIn.reason === "low_weigh_ins" || insufficientCheckIn.reason === "no_recent_weight");
    card = {
      title: "Your plan was updated",
      lines: [
        narrated?.key === noticeKey
          ? narrated.text
          : formatCheckInFallbackNarrative(insufficientCheckIn),
      ],
      action: needsWeight ? "Log bodyweight" : "Done",
      onAction: needsWeight
        ? () => {
            setIsLogging(true);
          }
        : snoozeWeighIn,
      ...(needsWeight ? { onSkip: snoozeWeighIn } : {}),
    };
  } else if (data && !hasDeclinedTape && wantsTape) {
    card = {
      title: "Make my plan more accurate",
      lines: ["Got a measuring tape? It takes a minute."],
      action: "Measure",
      onAction: () => {
        router.navigate("/app/(settings)/tape");
      },
      onSkip: declineTape,
    };
  } else if (hasLogged && asksReminders) {
    card = {
      title: "Get gentle reminders?",
      lines: ["We'll nudge you at mealtimes, only when you haven't logged yet."],
      action: "Turn on",
      onAction: () => {
        setAsksReminders(false);
        void enableNotifications();
      },
      onSkip: () => {
        setAsksReminders(false);
        markAskedForNotifications();
      },
    };
  }
  if (!card) return logModal;
  const { title, lines, action, onAction, onSkip, skipLabel } = card;

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <Surface style={styles.card}>
        <View style={styles.text}>
          <Text variant="headline">{title}</Text>
          {lines.map((line) => (
            <Text key={line} variant="subhead" tone="textSecondary" numeric>
              {line}
            </Text>
          ))}
        </View>
        <View style={styles.buttons}>
          {onSkip && (
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                onSkip();
              }}
            >
              {skipLabel ?? "Not now"}
            </Button>
          )}
          <Button
            size="sm"
            onPress={() => {
              onAction();
            }}
          >
            {action}
          </Button>
        </View>
      </Surface>
      {logModal}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    backgroundColor: "transparent",
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
  },
  card: {
    gap: space.md,
  },
  text: {
    gap: space.xs,
  },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space.sm,
  },
});
