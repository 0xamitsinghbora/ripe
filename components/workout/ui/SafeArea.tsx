import {
  SafeAreaView,
  SafeAreaViewProps,
} from "react-native-safe-area-context";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export default function SafeArea({ style, ...props }: SafeAreaViewProps) {
  const { color } = useColors();
  return (
    <SafeAreaView
      style={[
        {
          flex: 1,
          backgroundColor: color("bg"),
          paddingTop: space.sm,
          paddingHorizontal: space.lg,
        },
        style,
      ]}
      {...props}
    />
  );
}
