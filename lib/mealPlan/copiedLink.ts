import * as Clipboard from "expo-clipboard";
import { Platform } from "react-native";
import logError from "@/lib/utils/logError";
import { webLink } from "./recipeLink";

/** The web link on the clipboard, or null. Other copied text is ignored and never kept. */
export async function readCopiedLink(): Promise<string | null> {
  try {
    // iOS asks "Allow paste?" when the text is read, so only when it is a link.
    if (Platform.OS === "ios" && !(await Clipboard.hasUrlAsync())) return null;
    return webLink(await Clipboard.getStringAsync());
  } catch (error) {
    logError("Read clipboard error", error);
    return null;
  }
}
