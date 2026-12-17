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
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { haptic } from "@/lib/ui/haptics";
import { gutter, minTouch, radius, space } from "@/lib/ui/tokens";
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

type PeekCarouselProps<T> = {
  items: readonly T[];
  keyExtractor: (item: T, index: number) => string;
  itemWidth: number;
  gap?: number;
  initialIndex?: number;
  /** Horizontal negative margin so cards bleed to screen edges past parent SafeArea gutter. */
  edgeBleed?: number;
  dotLabel?: (item: T, index: number) => string;
  accessibilityRole?: "radiogroup";
  style?: ViewStyle;
  renderItem: (info: {
    item: T;
    index: number;
    isActive: boolean;
    scrollToItem: () => void;
  }) => React.ReactNode;
};

/**
 * Centered snap-to-card horizontal carousel with peeking adjacent cards,
 * smooth scale/opacity falloff, and animated pill indicators.
 */
export function PeekCarousel<T>({
  items,
  keyExtractor,
  itemWidth,
  gap = space.md,
  initialIndex = 0,
  edgeBleed = gutter,
  dotLabel,
  accessibilityRole,
  style,
  renderItem,
}: PeekCarouselProps<T>) {
  const { width: screenWidth } = useWindowDimensions();
  const clampedInitial = Math.min(Math.max(initialIndex, 0), Math.max(0, items.length - 1));
  const sideInset = Math.round((screenWidth - itemWidth) / 2);
  const snapInterval = itemWidth + gap;
  const snapOffsets = useMemo(
    () => items.map((_, i) => i * snapInterval),
    [items, snapInterval],
  );

  const [activeIndex, setActiveIndex] = useState(clampedInitial);
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const scrollRef = useRef<Animated.ScrollView>(null);
  const scrollX = useSharedValue(clampedInitial * snapInterval);
  const didInitialScroll = useRef(false);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  const scrollToIndex = (index: number, animated = true) => {
    if (items.length <= 0) return;
    const clamped = Math.min(Math.max(index, 0), items.length - 1);
    setActiveIndex(clamped);
    scrollRef.current?.scrollTo({
      x: clamped * snapInterval,
      y: 0,
      animated,
    });
  };

  useEffect(() => {
    if (!didInitialScroll.current) return;
    const clamped = Math.min(Math.max(activeIndexRef.current, 0), Math.max(0, items.length - 1));
    if (clamped !== activeIndexRef.current) setActiveIndex(clamped);
    const x = clamped * snapInterval;
    scrollX.value = x;
    scrollRef.current?.scrollTo({ x, y: 0, animated: false });
  }, [snapInterval, items.length, scrollX]);

  const handleScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (snapInterval <= 0 || items.length <= 0) return;
    const next = Math.min(
      Math.max(Math.round(event.nativeEvent.contentOffset.x / snapInterval), 0),
      items.length - 1,
    );
    setActiveIndex(next);
  };

  return (
    <View style={[styles.peekContainer, style]}>
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToOffsets={snapOffsets}
        disableIntervalMomentum
        overScrollMode={Platform.OS === "android" ? "never" : "auto"}
        onScroll={onScroll}
        onMomentumScrollEnd={handleScrollEnd}
        onScrollEndDrag={handleScrollEnd}
        onContentSizeChange={() => {
          if (didInitialScroll.current) return;
          didInitialScroll.current = true;
          if (clampedInitial > 0) {
            scrollRef.current?.scrollTo({
              x: clampedInitial * snapInterval,
              y: 0,
              animated: false,
            });
          }
        }}
        style={[styles.peekScroll, { marginHorizontal: -edgeBleed }]}
        contentContainerStyle={[
          styles.peekContent,
          { paddingHorizontal: sideInset, gap },
        ]}
        accessibilityRole={accessibilityRole}
      >
        {items.map((item, index) => (
          <PeekCardFrame
            key={keyExtractor(item, index)}
            index={index}
            itemWidth={itemWidth}
            snapInterval={snapInterval}
            scrollX={scrollX}
          >
            {renderItem({
              item,
              index,
              isActive: index === activeIndex,
              scrollToItem: () => {
                scrollToIndex(index);
              },
            })}
          </PeekCardFrame>
        ))}
      </Animated.ScrollView>

      {items.length > 1 && (
        <View style={styles.dotsRow} accessibilityRole="tablist">
          {items.map((item, index) => (
            <PeekDot
              key={keyExtractor(item, index)}
              index={index}
              total={items.length}
              label={dotLabel?.(item, index) ?? `Option ${index + 1}`}
              scrollX={scrollX}
              snapInterval={snapInterval}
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

function PeekCardFrame({
  index,
  itemWidth,
  snapInterval,
  scrollX,
  children,
}: {
  index: number;
  itemWidth: number;
  snapInterval: number;
  scrollX: SharedValue<number>;
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const animatedStyle = useAnimatedStyle(() => {
    const pos = snapInterval > 0 ? scrollX.value / snapInterval : 0;
    const scale = reduceMotion
      ? 1
      : interpolate(pos, [index - 1, index, index + 1], [0.92, 1, 0.92], Extrapolation.CLAMP);
    const opacity = interpolate(
      pos,
      [index - 1, index, index + 1],
      [0.68, 1, 0.68],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ scale }],
      opacity,
    };
  });

  return <Animated.View style={[{ width: itemWidth }, animatedStyle]}>{children}</Animated.View>;
}

type DotProps = {
  index: number;
  total: number;
  scrollX: SharedValue<number>;
  isSelected: boolean;
  onPress: () => void;
};

const DOT_SIZE = 8;
const DOT_ACTIVE_WIDTH = 20;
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

function PeekDot({
  index,
  total,
  label,
  scrollX,
  snapInterval,
  isSelected,
  onPress,
}: {
  index: number;
  total: number;
  label: string;
  scrollX: SharedValue<number>;
  snapInterval: number;
  isSelected: boolean;
  onPress: () => void;
}) {
  const { color } = useColors();
  const activeColor = color("accent");
  const inactiveColor = color("border");

  const animatedStyle = useAnimatedStyle(() => {
    const pos = snapInterval > 0 ? scrollX.value / snapInterval : 0;
    return {
      width: interpolate(
        pos,
        [index - 1, index, index + 1],
        [DOT_SIZE, DOT_ACTIVE_WIDTH, DOT_SIZE],
        Extrapolation.CLAMP,
      ),
      backgroundColor: interpolateColor(
        pos,
        [index - 1, index, index + 1],
        [inactiveColor, activeColor, inactiveColor],
      ),
    };
  });

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={`${label}, option ${index + 1} of ${total}`}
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
  peekContainer: {
    gap: space.sm,
  },
  peekScroll: {
    flexGrow: 0,
  },
  peekContent: {
    alignItems: "center",
    paddingVertical: 4,
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: space.xs,
  },
});
