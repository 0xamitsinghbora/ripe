import React from "react";
import Text, { TextProps } from "./Text";

export default function Title({ variant = "title1", ...rest }: TextProps) {
  return <Text {...rest} variant={variant} weight="600" style={rest.style} />;
}
