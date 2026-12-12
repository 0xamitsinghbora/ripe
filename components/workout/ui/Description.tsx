import { StyleSheet, TextProps } from "react-native";
import Text from "./Text";
import { typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export default function Description({ style, ...props }: TextProps) {
  const { color } = useColors();
  return <Text style={[styles.description, { color: color("textSecondary") }, style]} {...props} />;
}

const styles = StyleSheet.create({
  description: {
    fontSize: typeScale.subhead.fontSize,
    fontWeight: "400",
  },
});
