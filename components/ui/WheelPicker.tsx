import { useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Pressable,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  View,
  ViewStyle,
  type LayoutChangeEvent,
} from "react-native";
import Text from "./Text";
import { radius, shadowFor } from "@/lib/ui/tokens";
import { haptic } from "@/lib/ui/haptics";
import { PICKER_DECELERATION } from "@/lib/ui/motion";
import useColors from "@/lib/ui/useColors";

type Props = {
  data: string[];
  onValueChange?: (value: string) => void;
  initialValue?: string;
  itemStyle?: ViewStyle;
  ref?: React.Ref<FlatList<string>>;
  /** Read out with the value, e.g. "Birth year". */
  accessibilityLabel?: string;
  /**
   * Rows shown, odd. Only the shown rows take a drag, so a taller wheel is
   * easier to grab.
   */
  visibleRows?: number;
  /** The question on the screen: the picked value is big, on a card band. */
  large?: boolean;
};

/** Height of one row, dp (meets 44pt+ touch target). */
export const WHEEL_ROW_HEIGHT = 44;

/**
 * The most rows (odd, 3 to `max`) a wheel can show in a flex: 1 column after
 * `reserved` dp of other content. A fixed 7-row wheel (308dp) spills over the
 * question text on small phones. `rows` is null until the column is measured;
 * render the wheel only then, so it mounts once at its final size.
 */
export function useFittedWheelRows(reserved: number, max = 7) {
  const [rows, setRows] = useState<number | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const fit = Math.floor((e.nativeEvent.layout.height - reserved) / WHEEL_ROW_HEIGHT);
    const odd = fit % 2 === 0 ? fit - 1 : fit;
    const next = Math.max(3, Math.min(max, odd));
    setRows((prev) => prev ?? next);
  };
  return { rows, onLayout };
}

/** Each row's opacity by its distance from the middle one. */
const ROW_OPACITY = [1, 0.45, 0.25, 0.15];

export default function WheelPicker({
  data,
  onValueChange,
  initialValue,
  itemStyle,
  ref,
  accessibilityLabel,
  visibleRows = 5,
  large = false,
}: Props) {
  const { color, scheme } = useColors();
  const numVisibleItems = visibleRows;
  const itemHeight = WHEEL_ROW_HEIGHT;
  const containerHeight = itemHeight * numVisibleItems;

  const paddingCount = Math.floor(numVisibleItems / 2);
  const paddingItems: string[] = Array.from({ length: paddingCount }, () => "");

  const paddedData: string[] = [...paddingItems, ...data, ...paddingItems];

  const initialScrollIndex = initialValue ? data.indexOf(initialValue) : 0;
  const safeInitialScrollIndex =
    initialScrollIndex > -1 ? initialScrollIndex : 0;

  const listRef = useRef<FlatList<string>>(null);
  // Drives the row dimming on the native thread.
  const scrollY = useRef(new Animated.Value(safeInitialScrollIndex * itemHeight)).current;
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      handleScroll(event);
    },
  });
  // The farther a row is from the middle, the fainter, so the picked value
  // stands out by more than the two thin lines.
  const rowOpacity = (dataIndex: number) => {
    const steps = ROW_OPACITY.length - 1;
    const inputRange = Array.from({ length: steps * 2 + 1 }, (_, i) => (dataIndex + i - steps) * itemHeight);
    const outputRange = [...ROW_OPACITY.slice(1).reverse(), ...ROW_OPACITY];
    return scrollY.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
  };
  // Large wheels swap to a bigger, heavier copy of the value as it reaches the middle.
  const pickedOpacity = (dataIndex: number) =>
    scrollY.interpolate({
      inputRange: [(dataIndex - 0.5) * itemHeight, dataIndex * itemHeight, (dataIndex + 0.5) * itemHeight],
      outputRange: [0, 1, 0],
      extrapolate: "clamp",
    });
  const aroundOpacity = (dataIndex: number) =>
    scrollY.interpolate({
      inputRange: [-3, -2, -1, -0.5, 0, 0.5, 1, 2, 3].map((step) => (dataIndex + step) * itemHeight),
      outputRange: [0.15, 0.3, 0.55, 0.6, 0, 0.6, 0.55, 0.3, 0.15],
      extrapolate: "clamp",
    });
  const setListRef = (list: FlatList<string> | null) => {
    listRef.current = list;
    if (typeof ref === "function") ref(list);
    else if (ref) ref.current = list;
  };

  // Tapping a row picks it: the wheel turns to it. Tapping the middle row
  // confirms the value already shown.
  const pick = (dataIndex: number) => {
    const value = data.at(dataIndex);
    if (value === undefined) return;
    listRef.current?.scrollToOffset({ offset: dataIndex * itemHeight, animated: true });
    haptic.selection();
    onValueChange?.(value);
  };

  const lastTick = useRef(-1);
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(event.nativeEvent.contentOffset.y / itemHeight);
    if (index !== lastTick.current) {
      if (lastTick.current !== -1) haptic.selection();
      lastTick.current = index;
    }
  };

  const handleMomentumScrollEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    const centeredIndex = Math.round(
      (offsetY + containerHeight / 2 - itemHeight / 2) / itemHeight
    );

    const clampedIndex = Math.max(
      0,
      Math.min(centeredIndex, paddedData.length - 1)
    );
    const value = paddedData.at(clampedIndex);
    if (value && onValueChange) {
      onValueChange(value);
    }
  };

  return (
    <View style={styles.container}>
      <View
        style={[styles.innerContainer, { height: containerHeight }]}
        accessibilityLabel={accessibilityLabel}
      >
        {/* Drawn under the list and lets touches through, so the whole wheel,
            not only the middle row, turns when dragged. */}
        <View style={styles.indicatorContainer} pointerEvents="none">
          <View
            style={[
              styles.indicator,
              {
                height: itemHeight - (large ? 0 : 4),
                backgroundColor: color(large ? "surface" : "fill"),
                boxShadow: large ? shadowFor("card", scheme) : undefined,
              },
            ]}
          />
        </View>
        <Animated.FlatList
          ref={setListRef}
          data={paddedData}
          keyExtractor={(item, index) => `${item}-${index}`}
          snapToInterval={itemHeight}
          decelerationRate={PICKER_DECELERATION}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onMomentumScrollEnd={handleMomentumScrollEnd}
          initialScrollIndex={safeInitialScrollIndex}
          getItemLayout={(_, index) => ({
            length: itemHeight,
            offset: itemHeight * index,
            index,
          })}
          renderItem={({ item, index }) =>
            item === "" ? (
              <View style={{ height: itemHeight }} />
            ) : (
              <Pressable
                onPress={() => {
                  pick(index - paddingCount);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.item,
                  { height: itemHeight, opacity: pressed ? 0.6 : 1 },
                  itemStyle,
                ]}
              >
                {large ? (
                  <>
                    <Animated.View style={{ opacity: aroundOpacity(index - paddingCount) }}>
                      <Text variant="title2" weight="600" numeric>
                        {item}
                      </Text>
                    </Animated.View>
                    <Animated.View
                      style={[styles.picked, { opacity: pickedOpacity(index - paddingCount) }]}
                      importantForAccessibility="no-hide-descendants"
                      accessibilityElementsHidden
                    >
                      <Text variant="title1" numeric>
                        {item}
                      </Text>
                    </Animated.View>
                  </>
                ) : (
                  <Animated.View style={{ opacity: rowOpacity(index - paddingCount) }}>
                    <Text weight="600">{item}</Text>
                  </Animated.View>
                )}
              </Pressable>
            )
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  innerContainer: {
    width: "100%",
  },
  indicatorContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  // A filled band like the platform pickers; the hairlines above and below it
  // drew a wireframe box.
  indicator: {
    width: "100%",
    borderRadius: radius.md,
  },
  picked: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  item: {
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
  },
});
