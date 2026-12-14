import React from "react";
import Text, { TextProps } from "./Text";

export default function Title({ variant = "title1", ...rest }: TextProps) {
  return <Text weight="600" {...rest} variant={variant} />;
}
