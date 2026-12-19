import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";

/** White status bar icons over a photo or the camera, only while that screen is on top. */
export default function LightStatusBar() {
  return useIsFocused() ? <StatusBar style="light" /> : null;
}
