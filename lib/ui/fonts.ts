import {
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { type FontFace } from "./fontFaces";

export { fontFamilyFor, type FontRole } from "./fontFaces";

/**
 * One family, Plus Jakarta Sans, at four weights. Titles and hero numbers are
 * 800; everything you read at size is 500 to 700. No serif, no italic.
 */
export const fontAssets: Record<FontFace, number> = {
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
};
