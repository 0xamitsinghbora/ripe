import Button from "@/components/ui/Button";
import Text from "@/components/ui/Text";
import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import { StyleSheet, View } from "react-native";
import { SquareCheckIcon, SquareIcon } from "lucide-react-native";
import React, { ComponentType, useEffect } from "react";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";

const AnimatedText = Animated.createAnimatedComponent(Text);

const STAGGER_MS = 30;

type IconComponentProps = {
  color?: string;
};

type IconProp = React.ReactElement | ComponentType<IconComponentProps>;

type OptionItemProps = {
  label: string;
  description?: string;
  Icon: IconProp;
  isSelected: boolean;
  onPress?: () => void;
  animated?: boolean;
  animationDelay?: number;
  index: number;
  multiple: boolean;
};

function OptionItem({
  label,
  description,
  Icon,
  isSelected,
  onPress,
  animated,
  animationDelay = 0,
  index,
  multiple,
}: OptionItemProps) {
  const { color } = useColors();
  const progress = useSharedValue(isSelected ? 1 : 0);
  const appearance = useSharedValue(animated ? 0 : 1);

  useEffect(() => {
    progress.value = withTiming(isSelected ? 1 : 0, {
      duration: 220,
      easing: Easing.inOut(Easing.quad),
    });
  }, [isSelected, progress]);

  useEffect(() => {
    if (!animated) {
      appearance.value = 1;
      return;
    }

    const springConfig = { stiffness: 500, damping: 30, mass: 0.9 } as const;

    appearance.value = 0;
    // A short, capped stagger: long lists used to leave the lower cards
    // invisible or washed out for about a second.
    appearance.value = withDelay(
      animationDelay + Math.min(index, 4) * STAGGER_MS,
      withSpring(1, springConfig)
    );
  }, [animated, animationDelay, appearance, index]);

  // Read at render so a theme change applies immediately (worklets copy these).
  const idleBg = color("surface");
  const activeBg = color("accent");
  const idleText = color("text");
  const activeText = color("onAccent");
  const idleSub = color("textSecondary");
  const activeSub = color("onAccent", 0.7);

  const animatedContainerStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(progress.value, [0, 1], [idleBg, activeBg]);
    return { backgroundColor };
  });

  const animatedLabelStyle = useAnimatedStyle(() => {
    const color = interpolateColor(
      progress.value,
      [0, 1],
      [idleText, activeText]
    );
    return { color };
  });
  const animatedDescriptionStyle = useAnimatedStyle(() => {
    const color = interpolateColor(
      progress.value,
      [0, 1],
      [idleSub, activeSub]
    );
    return { color };
  });
  const animatedAppearanceStyle = useAnimatedStyle(() => {
    const scale = 0.95 + appearance.value * 0.05;
    return {
      transform: [{ scale }],
      opacity: appearance.value,
    };
  });

  return (
    <Animated.View style={[styles.optionWrapper, animatedAppearanceStyle]}>
      <Button
        style={[styles.optionButton, animatedContainerStyle]}
        haptics={false}
        accessibilityRole={multiple ? "checkbox" : "radio"}
        accessibilityState={multiple ? { checked: isSelected } : { selected: isSelected }}
        onPress={() => {
          haptic.selection();
          onPress?.();
        }}
      >
        <View style={[styles.iconContainer, { backgroundColor: color("fill") }]}>
          {React.isValidElement(Icon)
            ? Icon
            : React.createElement(Icon, {
                color: color("text"),
              })}
        </View>

        <View style={styles.labelContainer}>
          <AnimatedText variant="body"
            style={[
              { fontWeight: description ? 600 : 500 },
              animatedLabelStyle,
            ]}
          >
            {label}
          </AnimatedText>
          {description && (
            <AnimatedText variant="subhead" style={animatedDescriptionStyle}>
              {description}
            </AnimatedText>
          )}
        </View>

        {/* Pick-several lists get a checkbox, so they read differently from
            the single-choice cards that move on by themselves (ISS-017). */}
        {multiple ? (
          isSelected ? (
            <SquareCheckIcon size={24} strokeWidth={2} color={activeText} />
          ) : (
            <SquareIcon size={24} strokeWidth={2} color={idleSub} />
          )
        ) : null}
      </Button>
    </Animated.View>
  );
}

export type SelectOption = {
  name: string;
  label: string;
  description?: string;
  Icon: IconProp;
};

type Props = {
  options: SelectOption[];
  selectedOptions?: string[];
  onSelectOption?: (optionName: string) => void;
  animated?: boolean;
  animationDelay?: number;
  /** Several can be picked (then Next): each card shows a checkbox. */
  multiple?: boolean;
};

export default function Select({
  options,
  selectedOptions,
  onSelectOption,
  animated = false,
  animationDelay = 0,
  multiple = false,
}: Props) {
  return (
    <View style={styles.container}>
      {options.map(({ name, label, description, Icon }, index) => (
        <OptionItem
          key={`option-${label}-${index}`}
          label={label}
          description={description}
          Icon={Icon}
          isSelected={!!selectedOptions?.includes(name)}
          onPress={() => onSelectOption?.(name)}
          animated={animated}
          animationDelay={animationDelay}
          index={index}
          multiple={multiple}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  optionWrapper: {
    width: "100%",
  },
  optionButton: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 68,
    height: "auto",
    width: "100%",
    borderRadius: radius.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.md,
  },
  iconContainer: {
    height: 44,
    width: 44,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  labelContainer: {
    flex: 1,
    gap: 2,
  },
});
