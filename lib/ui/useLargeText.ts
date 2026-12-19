import { useWindowDimensions } from "react-native";

/** From this system text size on, things side by side go under each other. */
const LARGE_TEXT_SCALE = 1.3;

/** Whether the phone's text size leaves no room for a row of cards. */
export default function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}
