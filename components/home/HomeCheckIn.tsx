import Button from "@/components/ui/Button";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import LogWeightModal from "@/components/weight/LogWeightModal";
import { isProtected } from "@/lib/body/safety";
import { wouldTapeHelp } from "@/lib/body/replan";
import { useAllMeals, useProfile } from "@/lib/db/hooks";
import { asksAboutPeriods } from "@/lib/body/periodCheck";
import { Toast } from "@/components/ui/Toast";
import {
  answerPeriods,
  applyAdaptationTargets,
  applyPlanUpdate,
  declineTape,
  dismissPlanNotice,
  skipLook,
  snoozeWeighIn,
} from "@/lib/db/repositories/profileRepository";
import { useTranslation } from "@/lib/i18n";
import { narrateCheckIn } from "@/lib/api/client";
import { formatCheckInFallbackNarrative } from "@/lib/nutrition/checkIn";
import useCheckIn from "@/lib/nutrition/useCheckIn";
import { canUseAiBatchPrep } from "@/lib/mealPlan/batchPrep";
import { getSubscriptionStatus } from "@/lib/subscription/subscription";
import { space } from "@/lib/ui/tokens";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  enableNotifications,
  hasAskedForNotifications,
  markAskedForNotifications,
} from "@/lib/notifications/notifications";
import { StyleSheet, View } from "react-native";

type CardContent = {
  title: string;
  lines: string[];
  action: string;
  onAction: () => void;
  onSkip?: () => void;
  /** The secondary button's label, when it isn't "Not now". */
  skipLabel?: string;
};

/** Keeps the plan up to date, says what changed, and asks for what it needs. */
export default function HomeCheckIn() {
  const { t, language } = useTranslation();
  const profile = useProfile();
  const { planNotice: notice, data, hasDeclinedTape } = profile;
  const router = useRouter();
  const { planUpdate, adaptationUpdate, insufficientCheckIn, askForWeight, calibrationLeft } = useCheckIn();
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

  const lang = language === "hi" ? "hi" : "en";
  const activeSummary = notice?.summary ?? insufficientCheckIn;
  const noticeKey = activeSummary
    ? `${notice?.kind ?? activeSummary.status}:${activeSummary.new_tdee}:${activeSummary.new_daily_targets.kcal}:${lang}`
    : null;

  useEffect(() => {
    if (!activeSummary || notice?.narrative || !noticeKey) return;
    if (!canUseAiBatchPrep(getSubscriptionStatus())) return;
    let active = true;
    void narrateCheckIn({ summary: activeSummary, language: lang })
      .then((res) => {
        if (active && res.narrative.trim()) setNarrated({ key: noticeKey, text: res.narrative.trim() });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeSummary, notice?.narrative, noticeKey, lang]);

  const logModal = <LogWeightModal visible={isLogging} setVisible={setIsLogging} />;

  let card: CardContent | undefined;
  if (notice) {
    const system = data?.measurementSystem;
    const { fromArrival, toArrival } = notice;
    const moved = fromArrival !== undefined && toArrival !== undefined;
    const isAhead = moved && toArrival < fromArrival;
    const date = (ms: number) => formatLocalDate(ms, { day: "numeric", month: "short", year: "numeric" });
    const weeksSooner = moved ? Math.round((fromArrival - toArrival) / (7 * 86_400_000)) : 0;
    const { checkpoint } = notice;
    // A passed checkpoint heads a routine update; a finished step keeps its own title.
    const isCheckpointTitle = checkpoint !== undefined && notice.kind === "update" && !isAhead && !notice.calibrated;
    card = {
      title: isAhead
        ? t("checkIn.titles.ahead")
        : notice.calibrated
          ? t("checkIn.titles.calibrated")
          : isCheckpointTitle
            ? t("journey.reached", { number: checkpoint.number })
            : t(`checkIn.titles.${notice.kind}`),
      lines: [
        ...(checkpoint ? [t("journey.reachedBody", { number: checkpoint.number, total: checkpoint.total })] : []),
        ...(isAhead ? [t("checkIn.aheadBody", { count: weeksSooner })] : []),
        ...(moved ? [t("checkIn.goalDate", { from: date(fromArrival), to: date(toArrival) })] : []),
        ...(notice.nextPlan
          ? [t("checkIn.next", { plan: t(`twinGoal.plan.${notice.nextPlan}`) })]
          : []),
        notice.goalWeight === undefined
          ? formatWeight(notice.weight, system)
          : `${formatWeight(notice.weight, system)} → ${formatWeight(notice.goalWeight, system)}`,
        `${notice.fromKcal} → ${notice.toKcal} kcal`,
        ...(notice.summary
          ? [
              notice.narrative ??
                (narrated?.key === noticeKey ? narrated.text : formatCheckInFallbackNarrative(notice.summary, lang)),
            ]
          : notice.isMeasured
            ? [t("checkIn.measured")]
            : []),
        ...(notice.hitCalorieFloor ? [t("checkIn.floorSuggestion")] : []),
      ],
      action: t("common.done"),
      onAction: dismissPlanNotice,
    };
  } else if (asksAboutPeriods(data, profile)) {
    // Lost periods on a cut or hard training are RED-S: the cut stops at once (ISS-031).
    card = {
      title: t("checkIn.periodsTitle"),
      lines: [t("checkIn.periodsBody")],
      action: t("checkIn.periodsRegular"),
      onAction: () => {
        answerPeriods(false);
      },
      skipLabel: t("checkIn.periodsStopped"),
      onSkip: () => {
        answerPeriods(true);
        Toast.show({ text: t("checkIn.periodsStoppedNote"), variant: "default" });
      },
    };
  } else if (data?.asksLook && !isProtected(data)) {
    card = {
      title: t("look.again"),
      lines: [t("checkIn.lookBody")],
      action: t("checkIn.lookButton"),
      onAction: () => {
        router.navigate("/app/(settings)/look");
      },
      onSkip: skipLook,
    };
  } else if (askForWeight) {
    const isCalibrating = calibrationLeft > 0;
    card = {
      title: t(isCalibrating ? "checkIn.calibrateTitle" : "checkIn.logTitle"),
      lines: [
        isCalibrating
          ? t("checkIn.calibrateBody", { count: calibrationLeft })
          : t("checkIn.logBody"),
      ],
      action: t("logBodyweight.title"),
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
      title: t("checkIn.titles.update"),
      lines: [
        narrated?.key === noticeKey
          ? narrated.text
          : formatCheckInFallbackNarrative(insufficientCheckIn, lang),
      ],
      action: needsWeight ? t("logBodyweight.title") : t("common.done"),
      onAction: needsWeight
        ? () => {
            setIsLogging(true);
          }
        : snoozeWeighIn,
      ...(needsWeight ? { onSkip: snoozeWeighIn } : {}),
    };
  } else if (data && !hasDeclinedTape && wouldTapeHelp(data)) {
    card = {
      title: t("measure.accurate"),
      lines: [t("measure.accurateBody")],
      action: t("measure.button"),
      onAction: () => {
        router.navigate("/app/(settings)/tape");
      },
      onSkip: declineTape,
    };
  } else if (hasLogged && asksReminders) {
    card = {
      title: t("notifications.ask.title"),
      lines: [t("notifications.ask.body")],
      action: t("notifications.ask.button"),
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
              {skipLabel ?? t("checkIn.notNow")}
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
