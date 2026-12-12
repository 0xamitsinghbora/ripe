import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import AppContextProvider from "@/context/AppContext";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { SplashScreen } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from "react-native-safe-area-context";
import { SplashScreenController } from "./SplashScreenController";
import { PortalHost } from "@rn-primitives/portal";
import ToastProvider from "./ui/Toast";
import OnboardingContextProvider from "@/context/OnboardingContext";
import WorkoutContextProvider from "@/context/WorkoutContext";
import WorkoutSessionProvider from "@/context/WorkoutSessionContext";
import ActiveWorkoutModal from "@/components/workout/session/ActiveWorkoutModal";
import WorkoutCompletedModal from "@/components/workout/session/WorkoutCompletedModal";
import ThemeProvider from "@/context/ThemeContext";
import { TranslationProvider } from "@/lib/i18n";
import { cleanLegacyApiKey } from "@/lib/db/repositories/settingsRepository";
import { startSync } from "@/lib/sync/engine";
import { PostHogProvider } from "posthog-react-native";
import { identifyAccount, posthog } from "@/lib/analytics";
import { getAccount } from "@/lib/api/session";
import { startSubscriptions } from "@/lib/subscription/subscription";
import { startUpdates } from "@/lib/updates/updates";
import { startNotifications } from "@/lib/notifications/notifications";
import { startHealth } from "@/lib/health/healthConnect";
import { startWidgets } from "@/lib/widgets/widgets";
import { startMinVersionCheck } from "@/lib/updates/minVersion";
import AppErrorBoundary from "./errors/AppErrorBoundary";
import UpdateRequiredGate from "./errors/UpdateRequiredGate";

type Props = {
  children: React.ReactNode;
};

void SplashScreen.preventAutoHideAsync();

export default function RootLayoutProvider({ children }: Props) {
  useEffect(() => {
    void cleanLegacyApiKey();
    const account = getAccount();
    if (account) identifyAccount(account);
    const stopSync = startSync();
    const stopSubscriptions = startSubscriptions();
    const stopUpdates = startUpdates();
    const stopNotifications = startNotifications();
    const stopHealth = startHealth();
    const stopWidgets = startWidgets();
    const stopMinVersion = startMinVersionCheck();
    return () => {
      stopMinVersion();
      stopSync();
      stopSubscriptions();
      stopUpdates();
      stopNotifications();
      stopHealth();
      stopWidgets();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Screens are tracked by ScreenTracker (expo-router hides the navigation container). */}
      <PostHogProvider client={posthog} autocapture={{ captureScreens: false, captureTouches: true }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <KeyboardProvider>
          <ThemeProvider>
            <TranslationProvider>
              <BottomSheetModalProvider>
                <AppContextProvider>
                  <WorkoutContextProvider>
                    <WorkoutSessionProvider>
                      <OnboardingContextProvider>
                        <SplashScreenController>
                          <StatusBar style="auto" />
                          <AppErrorBoundary>
                            <UpdateRequiredGate>{children}</UpdateRequiredGate>
                          </AppErrorBoundary>
                          <ActiveWorkoutModal />
                          <WorkoutCompletedModal />
                          <ToastProvider />
                          <PortalHost />
                        </SplashScreenController>
                      </OnboardingContextProvider>
                    </WorkoutSessionProvider>
                  </WorkoutContextProvider>
                </AppContextProvider>
              </BottomSheetModalProvider>
            </TranslationProvider>
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
      </PostHogProvider>
    </GestureHandlerRootView>
  );
}
