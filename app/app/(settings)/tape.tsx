import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { RulerIcon } from "lucide-react-native";
import TapeSheet from "@/components/body/TapeSheet";
import LineChart from "@/components/ui/LineChart";
import ListSection from "@/components/ui/ListSection";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { OPTIONAL_WAIST_KEYS, signed, TAPE_LABELS, tapeChange, waistPill, waistSiteStats, type TapeKey } from "@/lib/body/measurements";
import { savedWaist, startMeasurements, type WaistSource } from "@/lib/body/startMeasurements";
import { useProfile } from "@/lib/db/hooks";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { cmToIn } from "@/lib/units/conversions";
import { formatMeasurement } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import type { ProfileData, TapeEntry } from "@/shared/domain";

const dayMonth = (at: number) => formatLocalDate(at, { day: "numeric", month: "short" });

const WAIST_BADGE: Record<WaistSource, string | undefined> = {
  tape: undefined,
  jeans: "jeans est.",
  setup: "est.",
  estimate: "est.",
};

const WAIST_CAPTION: Record<WaistSource, string> = {
  tape: "Your line starts the next time you measure.",
  jeans: "From your jeans size in setup. A tape makes your plan more accurate.",
  setup: "From setup. A tape makes your plan more accurate.",
  estimate: "A guess from your height and weight. A tape makes your plan more accurate.",
};

function WaistCard({
  data,
  entries,
  waist,
  source,
}: {
  data: ProfileData;
  entries: readonly TapeEntry[];
  waist: number;
  source: WaistSource;
}) {
  const { tint, ink } = useColorFamily("fiber");
  const system = data.measurementSystem;
  const pill = waistPill(entries, system);
  const unit = system === "imperial" ? "in" : "cm";
  const badge = WAIST_BADGE[source];
  return (
    <Surface style={styles.waist}>
      <View style={styles.waistHead}>
        <View>
          <Text variant="caption" weight="600" tone="textSecondary">
            Waist
          </Text>
          <View style={styles.value}>
            <Text variant="title1" weight="800" numeric>
              {formatMeasurement(waist, system)}
            </Text>
            {badge ? (
              <Text variant="caption" tone="textTertiary">
                {badge}
              </Text>
            ) : null}
          </View>
        </View>
        {pill ? (
          <View style={[styles.pill, { backgroundColor: tint }]}>
            <Text variant="caption" weight="700" color={ink} numeric>
              {pill}
            </Text>
          </View>
        ) : null}
      </View>
      {entries.length > 1 ? (
        <LineChart
          data={entries.map((e) => ({
            label: dayMonth(e.at),
            value: Math.round(system === "imperial" ? cmToIn(e.waist) : e.waist),
          }))}
          height={110}
          unit={unit}
          wholeNumbers
        />
      ) : (
        <Text variant="subhead" tone="textSecondary">
          {WAIST_CAPTION[source]}
        </Text>
      )}
    </Surface>
  );
}

const NO_ENTRIES: TapeEntry[] = [];

/** YU-04: what the tape says, how it changed, and adding the next one. */
export default function MeasurementsScreen() {
  const { color } = useColors();
  const { data, measurements = NO_ENTRIES } = useProfile();
  const [isAdding, setIsAdding] = useState(false);
  if (!data) return null;
  const others: TapeKey[] = data.sex === "female" ? ["neck", "hip"] : ["neck"];
  const values = startMeasurements(data);
  const waistSource: WaistSource = savedWaist(data)?.source ?? "estimate";
  const system = data.measurementSystem;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.stack}>
          <WaistCard data={data} entries={measurements} waist={values.waist} source={waistSource} />
          <ListSection title="Waist split">
            {OPTIONAL_WAIST_KEYS.map((key) => {
              const stats = waistSiteStats(measurements, key, system);
              const startText = stats.start === undefined ? "—" : formatMeasurement(stats.start, system);
              return (
                <View key={key} accessible style={styles.row}>
                  <View style={styles.name}>
                    <Text weight="600">{TAPE_LABELS[key]}</Text>
                    <Text variant="caption" tone="textTertiary" numeric>
                      {stats.start === undefined ? "Optional" : `Start ${startText}`}
                    </Text>
                  </View>
                  {stats.change === undefined ? null : (
                    <Text variant="subhead" weight="500" tone="textSecondary" numeric>
                      {signed(stats.change)}
                    </Text>
                  )}
                  <Text weight="800" numeric style={styles.number}>
                    {stats.now === undefined ? "—" : formatMeasurement(stats.now, system)}
                  </Text>
                </View>
              );
            })}
          </ListSection>
          <ListSection>
            {others.map((key) => {
              const change = tapeChange(measurements, key, system);
              const isGuess = data[key] === undefined;
              return (
                <View key={key} accessible style={styles.row}>
                  <Text weight="600" style={styles.name}>
                    {TAPE_LABELS[key]}
                  </Text>
                  {change === undefined ? null : (
                    <Text variant="subhead" weight="500" tone="textSecondary" numeric>
                      {signed(change)}
                    </Text>
                  )}
                  <Text weight="800" numeric style={styles.number}>
                    {formatMeasurement(values[key], system)}
                  </Text>
                  {isGuess ? (
                    <Text variant="caption" tone="textTertiary">
                      est.
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </ListSection>
          <Surface padding="md" style={styles.tip}>
            <RulerIcon size={22} strokeWidth={2} color={color("textSecondary")} />
            <Text variant="subhead" weight="500" tone="textSecondary" style={styles.tipText}>
              Measure in the morning, same spot each time. Every 2 weeks is enough.
            </Text>
          </Surface>
        </View>
      </ScreenMainScrollView>
      <ScreenFooter>
        <ScreenFooterButton
          size="lg"
          onPress={() => {
            setIsAdding(true);
          }}
        >
          Add measurements
        </ScreenFooterButton>
      </ScreenFooter>
      <TapeSheet
        visible={isAdding}
        data={data}
        onClose={() => {
          setIsAdding(false);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  waist: { gap: space.md },
  waistHead: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: space.sm },
  value: { flexDirection: "row", alignItems: "baseline", gap: space.xs },
  pill: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.full },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg },
  name: { flex: 1, minWidth: 0 },
  number: { minWidth: 64, textAlign: "right" },
  tip: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg },
  tipText: { flex: 1, minWidth: 0 },
});
