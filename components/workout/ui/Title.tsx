import { StyleSheet, TextProps } from "react-native";
import Text from "./Text";
import { typeScale } from "@/lib/ui/tokens";

export default function Title({ style, ...props }: TextProps) {
  return <Text style={[styles.title, style]} {...props} />;
}

const styles = StyleSheet.create({
  title: {
    fontSize: typeScale.title1.fontSize,
    fontWeight: 700,
  },
});
