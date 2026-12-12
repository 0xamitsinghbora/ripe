import SafeArea from "../SafeArea";
import { I18nManager, StyleSheet, View, ViewStyle } from "react-native";
import Button from "../Button";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EllipsisVerticalIcon,
  LucideIcon,
} from "lucide-react-native";
import Text from "../Text";
import useColors from "@/lib/ui/useColors";
import { Href, useRouter } from "expo-router";
import Popover, { PopoverOption } from "../Popover";
import { ComponentProps, createContext, useContext } from "react";
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import { useTranslation } from "@/lib/i18n";
import { minTouch, space } from "@/lib/ui/tokens";

/** Lets header children (the title) react to the screen's scroll position. */
const ScrollYContext = createContext<SharedValue<number> | undefined>(undefined);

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
      <View style={styles.container}>
        <ScrollYContext.Provider value={scrollY}>{children}</ScrollYContext.Provider>
      </View>
      <Animated.View
        pointerEvents="none"
        style={[styles.divider, { backgroundColor: color("border") }, dividerStyle]}
      />
    </SafeArea>
  );
}

export function ScreenHeaderButton({
  Icon,
  ...buttonProps
}: {
  Icon: LucideIcon;
} & ComponentProps<typeof Button>) {
  const { color } = useColors();
  return (
    <Button
      size="sm"
      variant="secondary"
      style={styles.button}
      {...buttonProps}
    >
      {/* Lucide defaults to black, invisible on the dark grey circle in dark mode. */}
      <Icon size={22} color={color("text")} />
    </Button>
  );
}

/**
 * Centered compact title. With `revealOnScroll`, it stays hidden while the
 * screen's large `ScreenMainTitle` is visible and fades in once that scrolls
 * away (iOS large-title behavior).
 */
export function ScreenHeaderTitle({
  title,
  revealOnScroll = false,
}: {
  title: string;
  revealOnScroll?: boolean;
}) {
  const scrollY = useContext(ScrollYContext);
  const reveal = revealOnScroll && scrollY !== undefined;
  const animatedStyle = useAnimatedStyle(() => {
    if (!reveal) return { opacity: 1, transform: [{ translateY: 0 }] };
    const y = scrollY.value;
    return {
      opacity: interpolate(y, [24, 48], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(y, [24, 48], [6, 0], Extrapolation.CLAMP) }],
    };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.title, animatedStyle]}>
      <Text variant="headline" numberOfLines={1}>
        {title}
      </Text>
    </Animated.View>
  );
}

export function ScreenHeaderBackButton({
  fallbackHref = "/app" as Href,
  onPress,
}: {
  fallbackHref?: Href;
  onPress?: () => void;
} = {}) {
  const { t } = useTranslation();
  const router = useRouter();

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(fallbackHref);
    }
  };

  return (
    <ScreenHeaderButton accessibilityLabel={t("common.back")}
      Icon={I18nManager.isRTL ? ArrowRightIcon : ArrowLeftIcon}
      onPress={handlePress}
    />
  );
}

export function ScreenHeaderActions({ options }: { options: PopoverOption[] }) {
  const { t } = useTranslation();
  return (
    <Popover
      trigger={<ScreenHeaderButton accessibilityLabel={t("common.more")} Icon={EllipsisVerticalIcon} />}
      options={options}
    />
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
  button: {
    minWidth: minTouch,
    minHeight: minTouch,
    aspectRatio: 1,
  },
  title: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
