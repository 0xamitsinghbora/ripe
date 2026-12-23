import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import NudgeCard from "./NudgeCard";
import LogWeightModal from "@/components/weight/LogWeightModal";
import { narrateCheckIn, readCachedCheckInNarrative } from "@/lib/api/client";
import useCoachNudges, { type CoachNudge } from "@/lib/coach/nudges";
import { useAllMeals, useProfile } from "@/lib/db/hooks";
import {
  applyAdaptationTargets,
  applyPlanUpdate,
  declineTape,
  dismissPlanNotice,
  skipLook,
  snoozeWeighIn,
} from "@/lib/db/repositories/profileRepository";
import {
  enableNotifications,
  hasAskedForNotifications,
  markAskedForNotifications,
} from "@/lib/notifications/notifications";
import { formatCheckInFallbackNarrative, heldCheckInTitle } from "@/shared/nutrition/checkInNarrative";
import { PLAN_PHASE_LABELS } from "@/lib/nutrition/planPhaseLabels";
import useCheckIn from "@/lib/nutrition/useCheckIn";
import useDayWater from "@/lib/nutrition/useDayWater";
import { addWater, useQuickWaterMl } from "./HomeWaterAdd";
import { haptic } from "@/lib/ui/haptics";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import { space } from "@/lib/ui/tokens";
import { formatWeight } from "@/lib/units/localization";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { formatLocalDate } from "@/lib/units/temporal";
import { WEEK_MS } from "@/shared/math";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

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
  goal: "You reached your goal",
  stopped: "Fat loss stopped: your weight is low",
  ahead: "You're ahead of plan",
  calibrated: "Your plan now uses your real weight",
};

/**
 * Keeps the plan up to date with priority check-in prompts and renders
 * today's coach recommendations as clean horizontal cards.
 */
export default function HomeCheckIn() {
  const profile = useProfile();
  const { planNotice: notice, data, hasDeclinedTape } = profile;
  const unit = useWeightUnit();
  const router = useRouter();
  const { planUpdate, adaptationUpdate, insufficientCheckIn, askForWeight, calibrationLeft, wantsTape } =
    useCheckIn();
  const { nudges: allNudges, dismiss } = useCoachNudges();
  const [todayDate] = useState(() => new Date());
  const water = useDayWater(todayDate);
  const quickWaterMl = useQuickWaterMl(water.system);
  // The next meal has its own card on this screen.
  const nudges = allNudges.filter((nudge) => nudge.kind !== "meal");
  const [isLogging, setIsLogging] = useState(false);
  const [narrated, setNarrated] = useState<{ key: string; text: string } | null>(null);
  // Avoids re-calling `/v1/nutrition/checkin/narrate` back-to-back for the same summary
  // when the server returns a non-model fallback (which isn't persisted in the AI cache).
  const attemptedNarrateKeysRef = useRef<Set<string>>(new Set());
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
    ? `${notice?.kind ?? activeSummary.status}:${activeSummary.new_tdee}:${activeSummary.new_daily_targets.kcal}:${unit}`
    : null;

  useEffect(() => {
    if (!activeSummary || notice?.narrative || !noticeKey) return;
    if (narrated?.key === noticeKey) return;
    const cached = readCachedCheckInNarrative({ summary: activeSummary, unit });
    if (cached) {
      setNarrated({ key: noticeKey, text: cached });
      return;
    }
    if (attemptedNarrateKeysRef.current.has(noticeKey)) return;
    attemptedNarrateKeysRef.current.add(noticeKey);
    let active = true;
    void narrateCheckIn({ summary: activeSummary, unit })
      .then((res) => {
        if (active && res.narrative.trim()) setNarrated({ key: noticeKey, text: res.narrative.trim() });
      })
      .catch(() => {
        attemptedNarrateKeysRef.current.delete(noticeKey);
      });
    return () => {
      active = false;
    };
  }, [activeSummary, narrated?.key, notice?.narrative, noticeKey, unit]);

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
    const isCheckpointTitle =
      checkpoint !== undefined && notice.kind === "update" && !isAhead && !notice.calibrated;
    card = {
      title: isAhead
        ? "You're ahead of plan"
        : notice.calibrated
          ? "Your plan now uses your real weight"
          : isCheckpointTitle
            ? `Checkpoint ${checkpoint.number} reached`
            : (CHECKIN_TITLES[notice.kind] ?? notice.kind),
      lines: [
        ...(checkpoint ? [`${checkpoint.number} of ${checkpoint.total} checkpoints done. Keep going.`] : []),
        ...(isAhead
          ? [
              weeksSooner === 1
                ? "You'll get there a week sooner."
                : `You'll get there ${weeksSooner} weeks sooner.`,
            ]
          : []),
        ...(moved ? [`Goal date: ${date(fromArrival)} → ${date(toArrival)}`] : []),
        ...(notice.nextPlan ? [`Next: ${PLAN_PHASE_LABELS[notice.nextPlan]}`] : []),
        notice.goalWeight === undefined
          ? formatWeight(notice.weight, system)
          : `${formatWeight(notice.weight, system)} → ${formatWeight(notice.goalWeight, system)}`,
        `${notice.fromKcal} → ${notice.toKcal} kcal`,
        ...(notice.summary
          ? [
              notice.narrative ??
                (narrated?.key === noticeKey ? narrated.text : formatCheckInFallbackNarrative(notice.summary, unit)),
            ]
          : notice.isMeasured
            ? ["Adjusted to how your weight changed."]
            : []),
        ...(notice.hitCalorieFloor
          ? [
              "This is the lowest we suggest for you. Eat a little more for a week, or walk 2,000 more steps a day, instead of cutting further.",
            ]
          : []),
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
          ? calibrationLeft === 1
            ? "1 more weigh-in this week turns your estimate into a real date."
            : `${calibrationLeft} more weigh-ins this week turn your estimate into a real date.`
          : "A few weigh-ins a week keep your calories accurate.",
      ],
      action: "Log weight",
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
      title: heldCheckInTitle(insufficientCheckIn),
      lines: [
        narrated?.key === noticeKey
          ? narrated.text
          : formatCheckInFallbackNarrative(insufficientCheckIn),
      ],
      action: needsWeight ? "Log weight" : "Done",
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

  const runNudgeAction = (nudge: CoachNudge) => {
    const action = nudge.action;
    if (!action) return;
    if (nudge.kind === "water") {
      addWater(quickWaterMl, new Date(), water.system, water.targetMl, "home_quick");
      return;
    }
    if ("ask" in action) {
      router.push("/app/(coach)/coach");
      return;
    }
    router.push(action.href);
  };

  if (!card && nudges.length === 0) return logModal;

  return (
    <View style={styles.section}>
      {card ? (
        <Animated.View entering={listEntering} exiting={listExiting} layout={listLayout}>
            <Surface style={styles.card}>
              <Text variant="overline" tone="textSecondary">
                Check-in
              </Text>
              <View style={styles.text}>
                <Text variant="headline">{card.title}</Text>
                {card.lines.map((line) => (
                  <Text key={line} variant="subhead" tone="textSecondary" numeric>
                    {line}
                  </Text>
                ))}
              </View>
              <View style={styles.buttons}>
                {card.onSkip ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      card.onSkip?.();
                    }}
                  >
                    {card.skipLabel ?? "Not now"}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  onPress={() => {
                    haptic.light();
                    card.onAction();
                  }}
                >
                  {card.action}
                </Button>
              </View>
            </Surface>
        </Animated.View>
      ) : null}

      {nudges.length > 0 ? (
        <View style={styles.nudgesBlock}>
          <Text variant="title2" accessibilityRole="header">
            Coach notes
          </Text>
          {nudges.map((nudge) => (
            <NudgeCard
              key={nudge.id}
              nudge={nudge}
              onPress={() => {
                runNudgeAction(nudge);
              }}
              onDismiss={() => {
                dismiss(nudge.id);
              }}
            />
          ))}
        </View>
      ) : null}

      {logModal}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 14,
  },
  card: {
    gap: space.sm,
  },
  text: {
    gap: space.xs,
  },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space.sm,
    paddingTop: space.xs,
  },
  nudgesBlock: {
    gap: space.sm,
  },
});
