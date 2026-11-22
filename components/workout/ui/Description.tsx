import getColor from "@/lib/workout/getColor";
import { StyleSheet, TextProps } from "react-native";
import Text from "./Text";
import useThemedStyles from "@/lib/ui/useThemedStyles";

export default function Description({ style, ...props }: TextProps) {
  const styles = useThemedStyles(makeStyles);
  return <Text style={[styles.description, style]} {...props} />;
}

const makeStyles = () =>
  StyleSheet.create({
  description: {
    fontSize: 14,
    fontWeight: 400,
    color: getColor("mutedForeground"),
  },
});
