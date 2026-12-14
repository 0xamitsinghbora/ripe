import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { navTitleStyle } from "./fonts";
import useColors from "./useColors";

/** The app's stack header: on the screen background, no shadow, minimal back button. */
export default function useStackScreenOptions(): NativeStackNavigationOptions {
  const { color } = useColors();
  return {
    headerShown: true,
    headerStyle: { backgroundColor: color("bg") },
    headerTintColor: color("text"),
    headerTitleStyle: { ...navTitleStyle, color: color("text") },
    headerShadowVisible: false,
    headerBackButtonDisplayMode: "minimal",
    contentStyle: { backgroundColor: color("bg") },
  };
}
