import { memo, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { clamp } from "@/shared/math";
import Text from "./Text";

type Props = {
  /** Whole steps: centimetres, or inches. */
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  /** Steps between tall, labelled ticks (10 cm, 12 in) and between middle ones. */
  major: number;
  middle: number;
  majorLabel: (value: number) => string;
  accessibilityLabel: string;
  /** The value in words, for screen readers ("172 cm"). */
  valueLabel: string;
};

/** Space between two ticks. */
const STEP = 10;
const TALL = 44;
const LABEL_WIDTH = 60;

const Ticks = memo(function Ticks({ min, max, major, middle, majorLabel }: Pick<Props, "min" | "max" | "major" | "middle" | "majorLabel">) {
  const { color } = useColors();
  return (
    <View style={styles.ticks}>
      {Array.from({ length: max - min + 1 }, (_, i) => {
        const at = min + i;
        const isMajor = at % major === 0;
        return (
          <View key={at} style={styles.slot}>
            <View
              style={[
                styles.tick,
                { height: isMajor ? TALL : at % middle === 0 ? 32 : 20, backgroundColor: color("goalLine") },
              ]}
            />
            {isMajor ? (
              <Text variant="caption" tone="textSecondary" numeric style={styles.label}>
                {majorLabel(at)}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
});

/** A ruler dragged under a fixed mark, one light tap of haptics a step. */
export default function Ruler({
  min,
  max,
  value,
  onChange,
  major,
  middle,
  majorLabel,
  accessibilityLabel,
  valueLabel,
}: Props) {
  const { color } = useColors();
  const scroller = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  // What the ruler itself last reported: any other value came from outside, so turn to it.
  const reported = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (width === 0 || reported.current === value) return;
    reported.current = value;
    scroller.current?.scrollTo({ x: (value - min) * STEP, animated: false });
  }, [width, value, min]);

  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (reported.current === undefined) return;
    const next = clamp(min + Math.round(nativeEvent.contentOffset.x / STEP), min, max);
    if (next === reported.current) return;
    reported.current = next;
    haptic.selection();
    onChange(next);
  };

  const nudge = (by: number) => {
    onChange(clamp(value + by, min, max));
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: valueLabel }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent }) => {
        nudge(nativeEvent.actionName === "increment" ? 1 : -1);
      }}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
      }}
      style={styles.ruler}
    >
      {width > 0 ? (
        <ScrollView
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={STEP}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={handleScroll}
          contentContainerStyle={{ paddingHorizontal: (width - STEP) / 2 }}
        >
          <Ticks min={min} max={max} major={major} middle={middle} majorLabel={majorLabel} />
        </ScrollView>
      ) : null}
      <View pointerEvents="none" style={[styles.mark, { left: width / 2 - 1.5, backgroundColor: color("text") }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ruler: { height: 88 },
  ticks: { flexDirection: "row" },
  slot: { width: STEP, alignItems: "center" },
  tick: { width: 2, borderRadius: radius.full },
  label: { position: "absolute", top: TALL + space.lg, width: LABEL_WIDTH, textAlign: "center" },
  mark: { position: "absolute", top: 0, width: 3, height: 56, borderRadius: radius.full },
});
