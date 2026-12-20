import useCountUp from "@/lib/ui/useCountUp";
import Text, { type TextProps } from "./Text";
import { formatInteger } from "@/shared/math";

type Props = Omit<TextProps, "children" | "numeric"> & {
  value: number;
  /** Formats the in-flight value. Defaults to rounded, locale-grouped. */
  format?: (value: number) => string;
  /** Text after the number, e.g. "g" or " kcal". */
  suffix?: string;
};

const defaultFormat = (v: number) => formatInteger(v);

/**
 * A number that counts to its new value instead of jumping (calories, macros,
 * volume). Always tabular so digits don't jitter while animating.
 */
export default function AnimatedNumber({ value, format = defaultFormat, suffix, ...rest }: Props) {
  const display = useCountUp(value);
  return (
    <Text {...rest} numeric>
      {format(display)}
      {suffix}
    </Text>
  );
}
