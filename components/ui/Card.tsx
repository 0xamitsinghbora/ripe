import useColors from "@/lib/ui/useColors";
import getShadow from "@/lib/ui/getShadow";
import { StyleSheet, View, ViewProps } from "react-native";

type Props = {
  children: React.ReactNode;
} & ViewProps;

export default function Card({ children, style, ...props }: Props) {
  const { color } = useColors();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: color("base"),
          borderColor: color("secondary"),
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    ...getShadow("sm"),
  },
});
