import "react-native-get-random-values";

import { Platform } from "react-native";
import { registerWidgetTaskHandler } from "react-native-android-widget";
import { defineNotificationTask, registerNotificationTask } from "./lib/notifications/backgroundLog";
import { widgetTaskHandler } from "./lib/widgets/widgets";

import "expo-router/entry";

// "Log it" on a reminder runs without the app UI too.
defineNotificationTask();
void registerNotificationTask();

// The home-screen widget is drawn by a headless JS task (lib/widgets).
if (Platform.OS === "android") registerWidgetTaskHandler(widgetTaskHandler);
