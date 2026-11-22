import {
  SafeAreaView,
  SafeAreaViewProps,
} from "react-native-safe-area-context";
import useLegacyColor from "@/lib/ui/useLegacyColor";

export default function SafeArea({ style, ...props }: SafeAreaViewProps) {
  const getColor = useLegacyColor();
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
