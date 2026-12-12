import React from "react";
import Text, { TextProps } from "./Text";
import useColors from "@/lib/ui/useColors";

export default function Description({ variant = "body", ...rest }: TextProps) {
  const { color } = useColors();

  return (
    <Text
      {...rest}
      variant={variant}
      style={[{ color: color("textSecondary") }, rest.style]}
    />
  );
}
