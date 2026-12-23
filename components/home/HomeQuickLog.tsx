import { useRouter } from "expo-router";
import { CalendarHeartIcon, CameraIcon, RulerIcon, ScanFaceIcon, TrendingUpIcon } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import LogPeriodSheet from "@/components/cycle/LogPeriodSheet";
import Chip from "@/components/ui/Chip";
import { canLogPeriod, cyclePhase, PERIOD_DAYS } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import { useProgressPhotos } from "@/lib/db/repositories/progressPhotoRepository";
import { photosOfGroup } from "@/lib/progress/progressPhotos";
import { useVisitTime } from "@/lib/progress/useProgress";
import { hasSkinGoal } from "@/lib/skin/hasSkinGoal";
import { gutter, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";

/**
 * One-tap shortcuts under Water/Weight on Today for logging things that used to
 * live in Settings: period, body photo, face/skin photo, measurements, progress.
 */
export default function HomeQuickLog() {
  const router = useRouter();
  const { color } = useColors();
  const periodFamily = useColorFamily("protein");
  const { data } = useProfile();
  const photos = useProgressPhotos();
  const cycle = useCycleLog();
  const now = useVisitTime();
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);

  const showPeriod = canLogPeriod(data);
  const showFacePhoto = hasSkinGoal(data, photosOfGroup(photos, "face").length);
  const phase = showPeriod && cycle.enabled ? cyclePhase(cycle.periods, now, data?.menopauseStage, cycle.usualCycleDays) : undefined;
  const periodLabel = phase
    ? `${phase.day <= PERIOD_DAYS ? "Period" : "Cycle"} · Day ${phase.day}`
    : "Log period";
  const iconColor = color("textSecondary");

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroller}
        contentContainerStyle={styles.row}
      >
        {showPeriod ? (
          <Chip
            compact
            label={periodLabel}
            accessibilityRole="button"
            icon={<CalendarHeartIcon size={15} strokeWidth={2} color={periodFamily.ink} />}
            onPress={() => {
              setIsPeriodOpen(true);
            }}
          />
        ) : null}
        <Chip
          compact
          label="Body"
          accessibilityRole="button"
          accessibilityLabel="Body photo"
          icon={<CameraIcon size={15} strokeWidth={2} color={iconColor} />}
          onPress={() => {
            router.push("/app/(home)/photos");
          }}
        />
        {showFacePhoto ? (
          <Chip
            compact
            label="Face"
            accessibilityRole="button"
            accessibilityLabel="Face photo"
            icon={<ScanFaceIcon size={15} strokeWidth={2} color={iconColor} />}
            onPress={() => {
              router.push({ pathname: "/app/(home)/photos", params: { pose: "face" } });
            }}
          />
        ) : null}
        <Chip
          compact
          label="Waist"
          accessibilityRole="button"
          icon={<RulerIcon size={15} strokeWidth={2} color={iconColor} />}
          onPress={() => {
            router.push("/app/(settings)/tape");
          }}
        />
        <Chip
          compact
          label="Progress"
          accessibilityRole="button"
          icon={<TrendingUpIcon size={15} strokeWidth={2} color={iconColor} />}
          onPress={() => {
            router.push("/app/(home)/progress");
          }}
        />
      </ScrollView>
      <LogPeriodSheet
        visible={isPeriodOpen}
        onClose={() => {
          setIsPeriodOpen(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  scroller: {
    marginHorizontal: -gutter,
  },
  row: {
    paddingHorizontal: gutter,
    paddingVertical: 2,
    gap: space.sm,
  },
});
