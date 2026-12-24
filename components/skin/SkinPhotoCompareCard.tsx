import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { progressPhotoSource } from "@/lib/api/client";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate } from "@/lib/units/temporal";
import type { SkinCheckInSummary, SkinObservationBand } from "@/shared/api";

type Props = {
  history: readonly SkinCheckInSummary[];
  localUriByCheckInId: Record<string, string>;
};

const BAND_LABEL: Record<SkinObservationBand, string> = {
  none: "None",
  mild: "Mild",
  moderate: "Mod.",
  noticeable: "High",
};

function imageSourceFor(
  item: SkinCheckInSummary,
  localUriByCheckInId: Record<string, string>,
) {
  const local = localUriByCheckInId[item.id];
  if (local) return { uri: local };
  return item.progressPhotoId ? progressPhotoSource(item.progressPhotoId) : undefined;
}

function nextDistinctIndex(current: number, other: number, length: number): number {
  if (length <= 1) return 0;
  let next = (current + 1) % length;
  if (next === other) next = (next + 1) % length;
  return next;
}

/**
 * Side-by-side comparison of two skin check-ins across weeks (FR-9).
 * Uses cached on-device thumbnails when available, otherwise private auth'd reads.
 */
export default function SkinPhotoCompareCard({ history, localUriByCheckInId }: Props) {
  const { color } = useColors();
  // History is newest-first: default compares oldest (before) vs newest (after).
  const [beforeIndex, setBeforeIndex] = useState(() => Math.max(0, history.length - 1));
  const [afterIndex, setAfterIndex] = useState(0);

  const clampedBefore = Math.min(beforeIndex, history.length - 1);
  const rawAfter = Math.min(afterIndex, history.length - 1);
  const clampedAfter =
    history.length >= 2 && rawAfter === clampedBefore
      ? nextDistinctIndex(rawAfter, clampedBefore, history.length)
      : rawAfter;
  const before = history.at(clampedBefore);
  const after = history.at(clampedAfter);

  const rows = useMemo(() => {
    if (!before || !after) return [];
    return [
      { label: "Oiliness", a: before.observations.oiliness, b: after.observations.oiliness },
      { label: "Dryness", a: before.observations.dryness, b: after.observations.dryness },
      {
        label: "Breakouts",
        a: before.observations.visibleBreakouts,
        b: after.observations.visibleBreakouts,
      },
      { label: "Redness", a: before.observations.redness, b: after.observations.redness },
      { label: "Uneven tone", a: before.observations.unevenTone, b: after.observations.unevenTone },
    ];
  }, [after, before]);

  if (history.length < 2 || !before || !after) return null;

  const beforeSrc = imageSourceFor(before, localUriByCheckInId);
  const afterSrc = imageSourceFor(after, localUriByCheckInId);
  const fmtDate = (iso: string) =>
    formatLocalDate(new Date(iso), { month: "short", day: "numeric" });

  return (
    <Surface padding="md" style={styles.card}>
      <Text variant="headline" weight="700">
        Compare progress
      </Text>
      <View style={styles.photos}>
        <View style={styles.photoCol}>
          {beforeSrc ? (
            <Image
              source={beforeSrc}
              style={styles.photo}
              contentFit="cover"
              accessibilityLabel={`Before photo from ${fmtDate(before.createdAt)}`}
            />
          ) : (
            <View style={[styles.photoPlaceholder, { backgroundColor: color("fill") }]} />
          )}
          <Text variant="caption" weight="600" tone="textSecondary">
            Before · {fmtDate(before.createdAt)}
          </Text>
          {history.length > 2 ? (
            <Chip
              compact
              label="Next photo"
              accessibilityRole="button"
              accessibilityLabel="Switch before photo"
              onPress={() => {
                setBeforeIndex((prev) => nextDistinctIndex(prev, clampedAfter, history.length));
              }}
            />
          ) : null}
        </View>

        <View style={styles.photoCol}>
          {afterSrc ? (
            <Image
              source={afterSrc}
              style={styles.photo}
              contentFit="cover"
              accessibilityLabel={`After photo from ${fmtDate(after.createdAt)}`}
            />
          ) : (
            <View style={[styles.photoPlaceholder, { backgroundColor: color("fill") }]} />
          )}
          <Text variant="caption" weight="600" tone="textSecondary">
            After · {fmtDate(after.createdAt)}
          </Text>
          {history.length > 2 ? (
            <Chip
              compact
              label="Next photo"
              accessibilityRole="button"
              accessibilityLabel="Switch after photo"
              onPress={() => {
                setAfterIndex((prev) => nextDistinctIndex(prev, clampedBefore, history.length));
              }}
            />
          ) : null}
        </View>
      </View>

      <View style={styles.obsTable}>
        {rows.map((row) => (
          <View key={row.label} style={styles.obsRow}>
            <Text variant="caption" tone="textSecondary" style={styles.obsLabel}>
              {row.label}
            </Text>
            <Text variant="caption" weight="600" tone="textSecondary">
              {BAND_LABEL[row.a]} → {BAND_LABEL[row.b]}
            </Text>
          </View>
        ))}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  photos: { flexDirection: "row", gap: space.sm },
  photoCol: { flex: 1, minWidth: 0, gap: space.xs, alignItems: "flex-start" },
  photo: { width: "100%", aspectRatio: 1, borderRadius: radius.md },
  photoPlaceholder: { width: "100%", aspectRatio: 1, borderRadius: radius.md },
  obsTable: { gap: space.xs, paddingTop: space.xs },
  obsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  obsLabel: { flex: 1, minWidth: 0 },
});
