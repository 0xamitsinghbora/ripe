import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { createElement } from "react";
import StackHeader from "@/components/ui/screen/StackHeader";
import useColors from "./useColors";

/** Every stack uses the app's own top bar (`StackHeader`). */
export default function useStackScreenOptions(): NativeStackNavigationOptions {
  const { color } = useColors();
  return {
    headerShown: true,
    header: (props) => createElement(StackHeader, props),
    contentStyle: { backgroundColor: color("bg") },
  };
}
