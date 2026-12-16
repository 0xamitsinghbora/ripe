import { initExecutorch } from "react-native-executorch";
import { ExpoResourceFetcher } from "react-native-executorch-expo-resource-fetcher";

// Only the scale reader and the label reader use on-device OCR, so they import
// this rather than the app setting it up at startup. Module scope: runs once.
initExecutorch({ resourceFetcher: ExpoResourceFetcher });
