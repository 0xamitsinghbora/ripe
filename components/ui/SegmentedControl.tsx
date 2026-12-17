import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import Button from "./Button";
import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";
import Text from "./Text";
import { useEffect, useRef, useState } from "react";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { radius, shadows } from "@/lib/ui/tokens";

type Props = {
  options: string[];
  selectedOption: string;
  onChange: (option: string) => void;
  size?: "sm" | "md";
};

export default function SegmentedControl({
  options,
  selectedOption,
  onChange: onChangeProp,
  size = "sm",
}: Props) {
  const isMd = size === "md";
  const onChange = (option: string) => {
    if (option !== selectedOption) haptic.selection();
    onChangeProp(option);
  };
  const [optionsWidths, setOptionsWidths] = useState<number[]>(
    options.map(() => 0)
  );
  const [containerHeight, setContainerHeight] = useState(isMd ? 48 : 40);

  const { color } = useColors();
  const indicatorInitializedRef = useRef(false);

  const indicatorLeft = useSharedValue(0);
  const indicatorWidth = useSharedValue(0);

  const selectedIndex = options.indexOf(selectedOption);
  const selectedIndexSV = useSharedValue(selectedIndex);

  useEffect(() => {
    if (selectedIndex < 0) return;
    selectedIndexSV.value = selectedIndex;

    const allMeasured =
      optionsWidths.length === options.length &&
      optionsWidths.every((w) => w > 0);
    if (!allMeasured) return;

    const width = optionsWidths.at(selectedIndex) ?? 0;
    const left = optionsWidths
      .slice(0, Math.max(0, selectedIndex))
      .reduce((acc, w) => acc + w, 0);

    const springConfig = { stiffness: 500, damping: 30, mass: 0.9 } as const;
    if (!indicatorInitializedRef.current) {
      indicatorInitializedRef.current = true;
      indicatorWidth.value = width;
      indicatorLeft.value = left;
    } else {
      indicatorWidth.value = withSpring(width, springConfig);
      indicatorLeft.value = withSpring(left, springConfig);
    }
  }, [
    selectedIndex,
    optionsWidths,
    indicatorLeft,
    indicatorWidth,
    options.length,
    selectedIndexSV,
  ]);

  const indicatorStyle = useAnimatedStyle(() => ({
    width: indicatorWidth.value,
    left: indicatorLeft.value,
    height: containerHeight,
  }));

  const onOptionLayout = (event: LayoutChangeEvent, index: number) => {
    const { width } = event.nativeEvent.layout;
    setOptionsWidths((prev) => {
      const newLayouts = [...prev];
      newLayouts[index] = width;
      return newLayouts;
    });
  };

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.buttonsContainer,
          isMd && styles.buttonsContainerMd,
          { backgroundColor: color("fill") },
        ]}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 0 && h !== containerHeight) setContainerHeight(h);
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            isMd && styles.indicatorMd,
            { backgroundColor: color("surface"), boxShadow: shadows.card },
            indicatorStyle,
          ]}
        />
        {options.map((option, index) => (
          <Button
            key={`option-${option}-${index}`}
            size={isMd ? "md" : "sm"}
            variant="ghost"
            style={[styles.segmentButton, isMd && styles.segmentButtonMd]}
            onLayout={(event) => {
              onOptionLayout(event, index);
            }}
            onPress={() => {
              onChange(option);
            }}
          >
            <OptionLabel
              label={option}
              index={index}
              selectedIndexSV={selectedIndexSV}
              idleColor={color("textSecondary")}
              activeColor={color("text")}
              isMd={isMd}
            />
          </Button>
        ))}
      </View>
    </View>
  );
}

const AnimatedText = Animated.createAnimatedComponent(Text);

type OptionLabelProps = {
  label: string;
  index: number;
  selectedIndexSV: SharedValue<number>;
  idleColor: string;
  activeColor: string;
  isMd: boolean;
};

function OptionLabel({ label, index, selectedIndexSV, idleColor, activeColor, isMd }: OptionLabelProps) {
  const progress = useDerivedValue(() =>
    withTiming(selectedIndexSV.value === index ? 1 : 0, { duration: 180 })
  );

  const animatedTextStyle = useAnimatedStyle(() => {
    const color = interpolateColor(
      progress.value,
      [0, 1],
      [idleColor, activeColor]
    );
    return { color };
  });

  return (
    <AnimatedText
      variant={isMd ? "body" : "subhead"}
      numberOfLines={1}
      maxFontSizeMultiplier={1.15}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      style={[styles.optionText, animatedTextStyle]}
    >
      {label}
    </AnimatedText>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  buttonsContainer: {
    flexDirection: "row",
    width: "100%",
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderCurve: "continuous",
  },
  buttonsContainerMd: {
    minHeight: 48,
    borderRadius: radius.lg,
  },
  segmentButton: {
    flex: 1,
    paddingHorizontal: 6,
  },
  segmentButtonMd: {
    minHeight: 48,
    paddingVertical: 10,
  },
  indicator: {
    top: 0,
    position: "absolute",
    borderRadius: radius.md,
    borderCurve: "continuous",
  },
  indicatorMd: {
    borderRadius: radius.lg,
  },
  optionText: {
    fontWeight: 600,
    textAlign: "center",
    width: "100%",
  },
});
