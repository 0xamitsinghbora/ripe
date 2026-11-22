import getColor from "@/lib/workout/getColor";
import {
  SafeAreaView,
  SafeAreaViewProps,
} from "react-native-safe-area-context";

export default function SafeArea({ style, ...props }: SafeAreaViewProps) {
  return (
    <SafeAreaView
      style={[
        {
          flex: 1,
          backgroundColor: getColor("background"),
          paddingTop: 8,
          paddingHorizontal: 16,
        },
        style,
      ]}
      {...props}
    />
  );
}
