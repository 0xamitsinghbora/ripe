import { memo, useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { haptic } from "@/lib/ui/haptics";
import { RULER_LABEL_WIDTH, RULER_STEP, rulerLabelOpacity } from "@/lib/ui/ruler";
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
const STEP = RULER_STEP;
const TALL = 44;
const LABEL_WIDTH = RULER_LABEL_WIDTH;

type LabelProps = {
  tickOffsetPx: number;
  scrollX: SharedValue<number>;
  viewportWidth: number;
  label: string;
};

const TickLabel = memo(function TickLabel({ tickOffsetPx, scrollX, viewportWidth, label }: LabelProps) {
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: rulerLabelOpacity(tickOffsetPx, scrollX.value, viewportWidth),
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.labelWrap, fadeStyle]}>
      <Text variant="caption" tone="textSecondary" numeric style={styles.label}>
        {label}
      </Text>
    </Animated.View>
  );
});

const Ticks = memo(function Ticks({
  min,
  max,
  major,
  middle,
  majorLabel,
  scrollX,
  viewportWidth,
}: Pick<Props, "min" | "max" | "major" | "middle" | "majorLabel"> & {
  scrollX: SharedValue<number>;
  viewportWidth: number;
}) {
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
              <TickLabel
                tickOffsetPx={(at - min) * STEP}
                scrollX={scrollX}
                viewportWidth={viewportWidth}
                label={majorLabel(at)}
              />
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
  const scroller = useRef<Animated.ScrollView>(null);
  const [width, setWidth] = useState(0);
  // What the ruler itself last reported: any other value came from outside, so turn to it.
  const reported = useRef<number | undefined>(undefined);
  const scrollX = useSharedValue((value - min) * STEP);
  const ready = useSharedValue(false);
  const lastStep = useSharedValue(value);

  useEffect(() => {
    if (width === 0 || reported.current === value) return;
    reported.current = value;
    const x = (value - min) * STEP;
    scrollX.value = x;
    lastStep.value = value;
    ready.value = true;
    scroller.current?.scrollTo({ x, animated: false });
  }, [width, value, min, scrollX, lastStep, ready]);

  const commitStep = useCallback(
    (next: number) => {
      if (reported.current === undefined || next === reported.current) return;
      reported.current = next;
      haptic.selection();
      onChange(next);
    },
    [onChange],
  );

  const handleScroll = useAnimatedScrollHandler((event) => {
    const x = event.contentOffset.x;
    scrollX.value = x;
    if (!ready.value) return;
    const next = Math.min(max, Math.max(min, min + Math.round(x / STEP)));
    if (next === lastStep.value) return;
    lastStep.value = next;
    scheduleOnRN(commitStep, next);
  });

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
        <Animated.ScrollView
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={STEP}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={handleScroll}
          contentContainerStyle={{ paddingHorizontal: (width - STEP) / 2 }}
        >
          <Ticks
            min={min}
            max={max}
            major={major}
            middle={middle}
            majorLabel={majorLabel}
            scrollX={scrollX}
            viewportWidth={width}
          />
        </Animated.ScrollView>
      ) : null}
      <View pointerEvents="none" style={[styles.mark, { left: width / 2 - 1.5, backgroundColor: color("text") }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ruler: { height: 88, overflow: "hidden" },
  ticks: { flexDirection: "row" },
  slot: { width: STEP, alignItems: "center" },
  tick: { width: 2, borderRadius: radius.full },
  labelWrap: { position: "absolute", top: TALL + space.lg, width: LABEL_WIDTH },
  label: { width: LABEL_WIDTH, textAlign: "center" },
  mark: { position: "absolute", top: 0, width: 3, height: 56, borderRadius: radius.full },
});
