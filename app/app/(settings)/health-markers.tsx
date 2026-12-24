import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import HealthMarkerSheet from "@/components/body/HealthMarkerSheet";
import LineChart from "@/components/ui/LineChart";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { useHealthMarkers } from "@/lib/db/hooks";
import { space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";
import { HEALTH_MARKER_KEYS, type HealthMarkerKey } from "@/shared/domain";
import {
  formatHealthMarkerDelta,
  formatHealthMarkerValue,
  HEALTH_MARKER_META,
  summarizeHealthMarkers,
  type HealthMarkerGroup,
} from "@/shared/progress/healthMarkers";

const shortDate = (at: number) => formatLocalDate(at, { day: "numeric", month: "short" });

function MarkerSection({
  title,
  group,
  summaries,
  onPick,
}: {
  title: string;
  group: HealthMarkerGroup;
  summaries: ReturnType<typeof summarizeHealthMarkers>;
  onPick: (key: HealthMarkerKey) => void;
}) {
  const keys = HEALTH_MARKER_KEYS.filter((k) => HEALTH_MARKER_META[k].group === group);

  return (
    <ListSection title={title}>
      {keys.map((key) => {
        const meta = HEALTH_MARKER_META[key];
        const summary = summaries[key];
        const latest = summary.latest;
        const deltaText =
          summary.delta !== undefined ? ` · ${formatHealthMarkerDelta(key, summary.delta)}` : "";
        const subtitle = latest
          ? `Last: ${shortDate(latest.at)}${deltaText}`
          : `Tap to record (${meta.unit})`;

        return (
          <View key={key}>
            <ListRow
              title={meta.label}
              subtitle={subtitle}
              value={latest ? formatHealthMarkerValue(key, latest.value) : "—"}
              onPress={() => {
                onPick(key);
              }}
            />
            {summary.series.length >= 2 ? (
              <View style={styles.chartWrap}>
                <LineChart
                  data={summary.series.map((e) => ({
                    label: shortDate(e.at),
                    value: e.value,
                  }))}
                  height={90}
                  unit={meta.unit}
                  wholeNumbers={meta.decimals === 0}
                />
              </View>
            ) : null}
          </View>
        );
      })}
    </ListSection>
  );
}

/** Blood, cardiovascular, and VO₂ max output markers in standard units. */
export default function HealthMarkersScreen() {
  const entries = useHealthMarkers();
  const summaries = useMemo(() => summarizeHealthMarkers(entries), [entries]);
  const [sheetKey, setSheetKey] = useState<HealthMarkerKey | undefined>();
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const openFor = (key?: HealthMarkerKey) => {
    setSheetKey(key);
    setIsSheetOpen(true);
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.stack}>
          <Surface tone="fill" padding="md">
            <Text variant="caption" tone="textSecondary">
              For personal tracking only — not medical advice or diagnosis. Units follow standard lab conventions.
            </Text>
          </Surface>
          <MarkerSection title="Blood markers" group="blood" summaries={summaries} onPick={openFor} />
          <MarkerSection title="Cardiovascular" group="cardio" summaries={summaries} onPick={openFor} />
        </View>
      </ScreenMainScrollView>
      <ScreenFooter>
        <ScreenFooterButton
          size="lg"
          onPress={() => {
            openFor(undefined);
          }}
        >
          Add reading
        </ScreenFooterButton>
      </ScreenFooter>
      <HealthMarkerSheet
        key={sheetKey ?? "default"}
        visible={isSheetOpen}
        initialKey={sheetKey}
        onClose={() => {
          setIsSheetOpen(false);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  chartWrap: { paddingHorizontal: space.lg, paddingBottom: space.md },
});
