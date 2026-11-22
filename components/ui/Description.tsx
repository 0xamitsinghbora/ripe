import React from "react";
import Text, { TextProps, FontSize } from "./Text";
import useColors from "@/lib/ui/useColors";

type Props = {
  size?: FontSize;
} & TextProps;

export default function Description({ size = "16", ...rest }: Props) {
  const { color } = useColors();

  return (
    <Text
      {...rest}
      size={size}
      style={[{ color: color("mutedForeground") }, rest.style]}
    />
  );
}
