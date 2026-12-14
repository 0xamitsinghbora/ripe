import "react-native-get-random-values";

import { Platform } from "react-native";
import { registerWidgetTaskHandler } from "react-native-android-widget";
import { widgetTaskHandler } from "./lib/widgets/widgets";

import "expo-router/entry";

// The home-screen widget is drawn by a headless JS task (lib/widgets).
if (Platform.OS === "android") registerWidgetTaskHandler(widgetTaskHandler);
