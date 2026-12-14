import {
  StyleSheet,
  useWindowDimensions,
  View,
  Pressable,
  ViewStyle,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Platform,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import React, { useMemo, useRef, useState } from "react";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  children: React.ReactNode;
  style?: ViewStyle;
  showIndicators?: boolean;
};

export default function Carousel({
  children,
  style,
  showIndicators = false,
}: Props) {
  const dimensions = useWindowDimensions();
  const scrollX = useSharedValue(0);
  const scrollViewRef = useRef<Animated.ScrollView>(null);
  const pages = useMemo(() => React.Children.toArray(children), [children]);
  const numChildren = pages.length;
  const [activeIndex, setActiveIndex] = useState(0);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x / dimensions.width;
    },
  });

  const scrollToIndex = (index: number) => {
    if (numChildren <= 0) return;
    const clamped = Math.min(Math.max(index, 0), numChildren - 1);
    setActiveIndex(clamped);
    scrollViewRef.current?.scrollTo({
      x: clamped * dimensions.width,
      animated: true,
    });
  };

  const handleMomentumScrollEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    const pageIndex = Math.round(
      event.nativeEvent.contentOffset.x / dimensions.width
    );
    setActiveIndex(Math.min(Math.max(pageIndex, 0), numChildren - 1));
  };

  return (
    <View style={[styles.container, style]}>
      <Animated.ScrollView
        horizontal
        ref={scrollViewRef}
        onScroll={onScroll}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        style={[{ width: dimensions.width }, styles.scrollView]}
        contentContainerStyle={{ width: dimensions.width * numChildren }}
        showsHorizontalScrollIndicator={false}
        overScrollMode={Platform.OS === "android" ? "never" : "auto"}
        pagingEnabled
      >
        {pages.map((child, pageIndex) => (
          <React.Fragment key={`carousel-page-${pageIndex}`}>
            {child}
          </React.Fragment>
        ))}
      </Animated.ScrollView>
      {showIndicators && numChildren > 1 && (
        <View style={styles.indicatorContainer} accessibilityRole="tablist">
          {pages.map((_, index) => (
            <CarouselDot
              key={index}
              index={index}
              total={numChildren}
              scrollX={scrollX}
              isSelected={activeIndex === index}
              onPress={() => {
                haptic.selection();
                scrollToIndex(index);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

type DotProps = {
  index: number;
  total: number;
  scrollX: SharedValue<number>;
  isSelected: boolean;
  onPress: () => void;
};

const DOT_SIZE = 8;
const DOT_HIT_SLOP = (minTouch - DOT_SIZE) / 2;

function CarouselDot({
  index,
  total,
  scrollX,
  isSelected,
  onPress,
}: DotProps) {
  const { color } = useColors();
  const activeColor = color("textSecondary");
  const inactiveColor = color("border");

  const animatedStyle = useAnimatedStyle(() => {
    return {
      backgroundColor: interpolateColor(
        scrollX.value,
        [index - 1, index, index + 1],
        [inactiveColor, activeColor, inactiveColor]
      ),
    };
  });

  // The animated colour lives on an inner view: Reanimated can't apply an
  // animated style returned from a Pressable's style function.
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={`Page ${index + 1} of ${total}`}
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      hitSlop={DOT_HIT_SLOP}
      onPress={onPress}
    >
      <Animated.View style={[styles.indicatorDot, animatedStyle]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  scrollView: {
    flexGrow: 0,
    overflow: "visible",
  },
  indicatorContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: space.sm,
  },
  indicatorDot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: radius.full,
  },
});
