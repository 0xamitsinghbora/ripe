import SafeArea from "../SafeArea";
import { StyleSheet, View, ViewStyle } from "react-native";
import useColors from "@/lib/ui/useColors";
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import { space } from "@/lib/ui/tokens";

export function ScreenHeader({
  children,
  scrollY,
  safeAreaStyle,
}: {
  children: React.ReactNode;
  scrollY?: SharedValue<number>;
  safeAreaStyle?: ViewStyle;
}) {
  const { color } = useColors();
  // A hairline (not a shadow) appears once content scrolls under the header.
  const dividerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY?.value ?? 0, [0, 16], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <SafeArea
      edges={["top", "left", "right"]}
      style={[styles.safeArea, safeAreaStyle]}
    >
      <View style={styles.container}>{children}</View>
      <Animated.View
        pointerEvents="none"
        style={[styles.divider, { backgroundColor: color("border") }, dividerStyle]}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    zIndex: 10,
    paddingBottom: space.md,
  },
  container: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    position: "relative",
  },
  divider: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
