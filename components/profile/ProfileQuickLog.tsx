import { useRouter } from "expo-router";
import { CalendarHeartIcon, CameraIcon, RulerIcon, ScaleIcon, ScanFaceIcon, TrendingUpIcon, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import TapeSheet from "@/components/body/TapeSheet";
import LogPeriodSheet from "@/components/cycle/LogPeriodSheet";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import LogWeightModal from "@/components/weight/LogWeightModal";
import { canLogPeriod, cycleValue } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { formatSavedWaist, savedWaist } from "@/lib/body/startMeasurements";
import { useWeighIns } from "@/lib/db/hooks";
import { useProgressPhotos } from "@/lib/db/repositories/progressPhotoRepository";
import { photoSummary } from "@/lib/progress/photoSummary";
import { photosOfGroup } from "@/lib/progress/progressPhotos";
import { hasSkinGoal } from "@/lib/skin/hasSkinGoal";
import { space, type FamilyKey } from "@/lib/ui/tokens";
import useLargeText from "@/lib/ui/useLargeText";
import { formatWeight } from "@/lib/units/localization";
import type { ProfileData } from "@/shared/domain";

type CardProps = {
  family: FamilyKey | "neutral";
  icon: LucideIcon;
  title: string;
  detail: string;
  onPress: () => void;
};

function QuickLogCard({ family, icon, title, detail, onPress }: CardProps) {
  const isLarge = useLargeText();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}`}
      onPress={onPress}
      style={isLarge ? styles.full : styles.half}
    >
      <Surface padding="none" style={[styles.inside, !isLarge && styles.stretch]}>
        <IconTile family={family} icon={icon} size={38} />
        <View style={styles.copy}>
          <Text weight="700" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={2} numeric>
            {detail}
          </Text>
        </View>
      </Surface>
    </PressableScale>
  );
}

/** One-tap logging right on the You tab: weight, period (or waist), body photo, face/skin photo. */
export default function ProfileQuickLog({ data, now }: { data: ProfileData; now: number }) {
  const router = useRouter();
  const weighIns = useWeighIns();
  const photos = useProgressPhotos();
  const cycle = useCycleLog();
  const isLarge = useLargeText();
  const [isWeightOpen, setIsWeightOpen] = useState(false);
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [isTapeOpen, setIsTapeOpen] = useState(false);

  const lastKg = weighIns.at(-1)?.kg ?? data.weight;
  const weightDetail = formatWeight(lastKg, data.measurementSystem);
  const showPeriod = canLogPeriod(data);
  const periodDetail = cycle.enabled ? cycleValue(cycle, now, data.menopauseStage) : "Log start";
  const waist = savedWaist(data);
  const waistDetail =
    waist === undefined ? "Add tape" : formatSavedWaist(waist, data.measurementSystem);
  const bodyDetail = photoSummary(
    photosOfGroup(photos, "body").map((p) => p.takenAt),
    now,
  );
  const facePhotos = photosOfGroup(photos, "face");
  const showSkin = hasSkinGoal(data, facePhotos.length);
  const faceDetail = photoSummary(
    facePhotos.map((p) => p.takenAt),
    now,
  );

  return (
    <View style={styles.section}>
      <Text variant="overline" tone="textSecondary" style={styles.label}>
        QUICK LOG
      </Text>
      <View style={[styles.grid, isLarge && styles.column]}>
        <View style={[styles.row, isLarge && styles.column]}>
          <QuickLogCard
            family="neutral"
            icon={ScaleIcon}
            title="Weight"
            detail={weightDetail}
            onPress={() => {
              setIsWeightOpen(true);
            }}
          />
          {showPeriod ? (
            <QuickLogCard
              family="protein"
              icon={CalendarHeartIcon}
              title="Period"
              detail={periodDetail}
              onPress={() => {
                setIsPeriodOpen(true);
              }}
            />
          ) : (
            <QuickLogCard
              family="neutral"
              icon={RulerIcon}
              title="Waist"
              detail={waistDetail}
              onPress={() => {
                setIsTapeOpen(true);
              }}
            />
          )}
        </View>
        <View style={[styles.row, isLarge && styles.column]}>
          <QuickLogCard
            family="fiber"
            icon={CameraIcon}
            title="Body photo"
            detail={bodyDetail}
            onPress={() => {
              router.push("/app/(home)/photos");
            }}
          />
          {showSkin ? (
            <QuickLogCard
              family="fat"
              icon={ScanFaceIcon}
              title="Face & skin"
              detail={faceDetail}
              onPress={() => {
                router.push({ pathname: "/app/(home)/photos", params: { pose: "face" } });
              }}
            />
          ) : (
            <QuickLogCard
              family="fat"
              icon={TrendingUpIcon}
              title="Progress"
              detail="Charts & trend"
              onPress={() => {
                router.push("/app/(home)/progress");
              }}
            />
          )}
        </View>
      </View>

      <LogWeightModal visible={isWeightOpen} setVisible={setIsWeightOpen} />
      <LogPeriodSheet
        visible={isPeriodOpen}
        onClose={() => {
          setIsPeriodOpen(false);
        }}
      />
      <TapeSheet
        visible={isTapeOpen}
        data={data}
        onClose={() => {
          setIsTapeOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  label: { paddingHorizontal: space.xs },
  grid: { gap: 10 },
  row: { flexDirection: "row", gap: 10 },
  column: { flexDirection: "column", gap: 10 },
  half: { flex: 1, minWidth: 0 },
  full: { width: "100%" },
  inside: { padding: 14, gap: 10 },
  stretch: { flex: 1 },
  copy: { gap: 2 },
});
