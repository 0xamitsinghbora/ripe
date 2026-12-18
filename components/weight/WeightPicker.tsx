import AnimateableText from "react-native-animateable-text";
import {
  PixelRatio,
  Pressable,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useDerivedValue,
  useSharedValue,
} from "react-native-reanimated";
import {
  Canvas,
  Group,
  matchFont,
  Path,
  Skia,
  Text as SkiaText,
} from "@shopify/react-native-skia";
import { haptic } from "@/lib/ui/haptics";
import { scheduleOnRN } from "react-native-worklets";
import { useMemo, useState } from "react";
// eslint-disable-next-line no-restricted-imports -- functional edge fade on the ruler, not decoration.
import { LinearGradient } from "expo-linear-gradient";
import useColors from "@/lib/ui/useColors";
import resolveFontFamily from "@/lib/ui/resolveFontFamily";
import { gutter, radius, space as tokensSpace, typeScale } from "@/lib/ui/tokens";
import { PICKER_DECELERATION } from "@/lib/ui/motion";

type Props = {
  minWeight: number;
  maxWeight: number;
  initialWeight: number;
  highlightedWeight?: number;
  highlightSide?: "left" | "right";
  formatWeight: (weight: number) => string;
  onChange?: (weight: number) => void;
  /** Makes the big number tappable, e.g. to type the weight instead. */
  onPressValue?: () => void;
  valueAccessibilityLabel?: string;
};

export default function WeightPicker({
  minWeight,
  maxWeight,
  initialWeight,
  highlightedWeight,
  highlightSide,
  formatWeight,
  onChange,
  onPressValue,
  valueAccessibilityLabel,
}: Props) {
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const dimensions = useWindowDimensions();

  const height = 75;
  const bigLineHeight = 40;
  const smallLineHeight = 25;
  const width = PixelRatio.roundToNearestPixel(dimensions.width - gutter * 2);
  const numBigLinesVisible = 5;
  const startInt = Math.ceil(minWeight);
  const endInt = Math.floor(maxWeight);
  const numBigLines = Math.max(0, endInt - startInt + 1);
  const totalTenths = Math.max(0, Math.round((maxWeight - minWeight) * 10));
  const rawSpace = width / ((numBigLinesVisible - 1) * 10);
  const space = PixelRatio.roundToNearestPixel(rawSpace);
  const defaultOffset = PixelRatio.roundToNearestPixel(
    (initialWeight - minWeight) * space * 10
  );
  const center = PixelRatio.roundToNearestPixel(width / 2);
  const contentWidth = width + totalTenths * space;

  const panX = useSharedValue(center - defaultOffset);
  const transform = useDerivedValue(() => [{ translateX: panX.value }]);

  const weight = useDerivedValue(() => {
    const weight =
      -panX.value / space / 10 + minWeight + (numBigLinesVisible - 1) / 2;
    const roundedWeight = Math.round(weight * 10) / 10;
    return Math.min(Math.max(roundedWeight, minWeight), maxWeight);
  });

  const primaryLinesPath = Skia.Path.Make();
  for (let w = startInt; w <= endInt; w++) {
    const xPos = (w - minWeight) * 10 * space;
    primaryLinesPath.moveTo(xPos, height);
    primaryLinesPath.lineTo(xPos, height - bigLineHeight);
  }

  const secondaryLinesPath = Skia.Path.Make();
  for (let k = 1; k <= Math.max(0, totalTenths - 1); k++) {
    const w = minWeight + k / 10;
    const isInteger = Math.abs(w - Math.round(w)) < 1e-6;
    if (isInteger) {
      continue;
    }

    const xPos = k * space;
    secondaryLinesPath.moveTo(xPos, height);
    secondaryLinesPath.lineTo(xPos, height - smallLineHeight);
  }

  const highlightedLinePath = Skia.Path.Make();
  if (highlightedWeight) {
    const xPos = (highlightedWeight - minWeight) * space * 10;
    const lineHeight =
      highlightedWeight % 1 === 0 ? bigLineHeight : smallLineHeight;

    highlightedLinePath.moveTo(xPos, height);
    highlightedLinePath.lineTo(xPos, height - lineHeight);
  }

  // Selection tick on each whole kg/lb, not every 0.1 (that would buzz).
  useAnimatedReaction(
    () => Math.floor(weight.value),
    (curr, prev) => {
      if (prev !== null && curr !== prev) scheduleOnRN(haptic.selection);
    },
  );

  const handleScroll = useAnimatedScrollHandler((event) => {
    panX.value = -event.contentOffset.x + center;
  });

  // The number sits above the ruler, in the space the container leaves there.
  const [containerHeight, setContainerHeight] = useState(0);
  const valueAreaHeight = Math.max(0, (containerHeight - height) / 2);

  const handleScrollEnd = () => {
    onChange?.(weight.value);
  };

  const labelFont = matchFont({
    fontFamily: Platform.select({ ios: "Helvetica", default: "sans-serif" }),
    fontSize: typeScale.caption.fontSize,
  });

  const animatedProps = {
    weightText: useAnimatedProps(() => ({
      text: formatWeight(weight.value),
    })),
  };

  return (
    <View
      style={styles.container}
      onLayout={(e) => {
        setContainerHeight(e.nativeEvent.layout.height);
      }}
    >
      {onPressValue && valueAreaHeight > 0 ? (
        <Pressable
          onPress={onPressValue}
          accessibilityRole="button"
          accessibilityLabel={valueAccessibilityLabel}
          style={[styles.valuePress, { height: valueAreaHeight }]}
        />
      ) : null}
      <Animated.ScrollView
        onScroll={handleScroll}
        onMomentumScrollEnd={handleScrollEnd}
        horizontal
        contentOffset={{ x: defaultOffset, y: 0 }}
        style={styles.scrollView}
        showsHorizontalScrollIndicator={false}
        snapToInterval={space}
        decelerationRate={PICKER_DECELERATION}
        scrollEventThrottle={16}
      >
        <View style={{ width: contentWidth }} />
      </Animated.ScrollView>
      <View style={[styles.innerContainer, { width, height }]}>
        {highlightSide && (
          <View
            style={[
              styles.highlightSide,
              {
                height: smallLineHeight,
                width: width / 2,
              },
              highlightSide === "left" ? { left: 0 } : { right: 0 },
            ]}
          />
        )}
        <LinearGradient
          colors={[color("bg"), color("bg", 0)]}
          style={[styles.leftGradient, { width: width / 8, height: height }]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          pointerEvents="none"
        />
        <LinearGradient
          colors={[color("bg"), color("bg", 0)]}
          style={[styles.rightGradient, { width: width / 8, height: height }]}
          start={{ x: 1, y: 0 }}
          end={{ x: 0, y: 0 }}
          pointerEvents="none"
        />
        {/* Spans the tick area only, so it never cuts through the number labels. */}
        <View style={[styles.indicator, { height: bigLineHeight + tokensSpace.xs, bottom: 0 }]} />
        <AnimateableText
          animatedProps={animatedProps.weightText}
          style={[styles.weightText, { bottom: height + tokensSpace.md }]}
        />

        <Canvas style={[styles.canvas, { height }]}>
          <Group transform={transform}>
            <Path
              path={primaryLinesPath}
              color={color("textSecondary")}
              style="stroke"
              strokeWidth={1}
            />
            <Path
              path={secondaryLinesPath}
              color={color("textSecondary", 0.5)}
              style="stroke"
              strokeWidth={1}
            />
            <Path
              path={highlightedLinePath}
              color={color("accent")}
              style="stroke"
              strokeWidth={2}
            />
            {Array.from({ length: numBigLines }, (_, i) => {
              const value = startInt + i;
              const label = String(value);
              const labelWidth = labelFont.measureText(label).width;
              return (
                <SkiaText
                  key={`label-${i}-${label}`}
                  text={label}
                  font={labelFont}
                  color={color("textSecondary")}
                  x={(value - minWeight) * 10 * space - labelWidth / 2}
                  y={height - bigLineHeight - tokensSpace.sm}
                />
              );
            })}
          </Group>
        </Canvas>
      </View>
    </View>
  );
}

const makeStyles = (color: ReturnType<typeof useColors>["color"]) =>
  StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollView: {
    height: "100%",
    position: "absolute",
    zIndex: 1,
  },
  innerContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
  highlightSide: {
    position: "absolute",
    backgroundColor: color("accent", 0.5),
    bottom: 0,
  },
  indicator: {
    backgroundColor: color("accent"),
    width: 3,
    borderRadius: radius.full,
    position: "absolute",
    zIndex: 2,
  },
  // The one number this screen asks for: display size, not a heading.
  weightText: {
    fontFamily: resolveFontFamily({ weight: "700", role: "display" }),
    fontSize: typeScale.display.fontSize,
    lineHeight: typeScale.display.lineHeight,
    letterSpacing: typeScale.display.letterSpacing,
    fontVariant: ["tabular-nums"],
    position: "absolute",
    color: color("text"),
    includeFontPadding: false,
  },
  leftGradient: {
    position: "absolute",
    left: 0,
    zIndex: 1,
  },
  rightGradient: {
    position: "absolute",
    right: 0,
    zIndex: 1,
  },
  valuePress: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    // Above the ruler's scroll view, which covers the whole picker.
    zIndex: 3,
  },
  canvas: {
    width: "100%",
  },
});
