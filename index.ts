import "react-native-get-random-values";

import { Platform } from "react-native";
import { registerWidgetTaskHandler } from "react-native-android-widget";
import { defineNotificationTask } from "./lib/notifications/backgroundLog";
import { widgetTaskHandler } from "./lib/widgets/widgets";

import "expo-router/entry";

// "Log it" on a reminder runs without the app UI too.
defineNotificationTask();

// The home-screen widget is drawn by a headless JS task (lib/widgets).
if (Platform.OS === "android") registerWidgetTaskHandler(widgetTaskHandler);
