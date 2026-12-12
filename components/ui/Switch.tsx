import { Switch as RNSwitch, type SwitchProps } from "react-native";
import { haptic } from "@/lib/ui/haptics";
import useColors from "@/lib/ui/useColors";

type Props = SwitchProps & {
  /** Fire subtle selection haptic on toggle. Defaults to true. */
  haptics?: boolean;
};

/**
 * Theme-aware native switch with semantic track/thumb tokens and selection haptics.
 */
export default function Switch({
  haptics = true,
  onValueChange,
  trackColor,
  thumbColor,
  ios_backgroundColor,
  value,
  disabled,
  ...rest
}: Props) {
  const { color } = useColors();

  return (
    <RNSwitch
      accessibilityRole="switch"
      accessibilityState={{ checked: Boolean(value), disabled: Boolean(disabled) }}
      trackColor={trackColor ?? { false: color("fill"), true: color("accent") }}
      thumbColor={thumbColor ?? color("white")}
      ios_backgroundColor={ios_backgroundColor ?? color("fill")}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (haptics && !disabled) haptic.selection();
        void onValueChange?.(next);
      }}
      {...rest}
    />
  );
}
