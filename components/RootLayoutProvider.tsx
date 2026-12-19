import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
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
import WorkoutSessionProvider from "@/context/WorkoutSessionContext";
import ActiveWorkoutModal from "@/components/workout/session/ActiveWorkoutModal";
import WorkoutCompletedModal from "@/components/workout/session/WorkoutCompletedModal";
import ThemeProvider from "@/context/ThemeContext";
import useColors from "@/lib/ui/useColors";
import { startUpdates } from "@/lib/updates/updates";
import { startNotifications } from "@/lib/notifications/notifications";
import { startHealth } from "@/lib/health/healthConnect";
import { startWidgets } from "@/lib/widgets/widgets";
import { startMinVersionCheck } from "@/lib/updates/minVersion";
import { storage } from "@/lib/storage/mmkv";
import { migrateStorage } from "@/lib/storage/migrations";
import { settleInterruptedMeals } from "@/lib/db/repositories/mealRepository";
import { pruneExpiredMealPhotos } from "@/lib/meal/pruneExpiredMealPhotos";
import { startTextMealQueue } from "@/lib/meal/logDescriptionMeal";
import { startFamilySync } from "@/lib/family/familySync";
import { startPlanPauseWatcher } from "@/lib/plans/pauseActions";
import { registerAttestationProvider } from "@/lib/auth/registerAttestation";
import { refreshEntitlementFromServer } from "@/lib/pricing/entitlementStore";
import { configurePurchases } from "@/lib/pricing/purchases";
import { startCloudAutoSync } from "@/lib/sync/autoSync";
import AppErrorBoundary from "./errors/AppErrorBoundary";
import AnalyticsProvider from "./analytics/AnalyticsProvider";
import AuthPromptHost from "./auth/AuthPromptHost";
import UpdateRequiredGate from "./errors/UpdateRequiredGate";

type Props = {
  children: React.ReactNode;
};

void SplashScreen.preventAutoHideAsync();

/** Status bar icons follow the app's theme, not the phone's: dark icons on Ripe's dark canvas were invisible. */
function ThemedStatusBar() {
  const { scheme } = useColors();
  return <StatusBar style={scheme === "dark" ? "light" : "dark"} />;
}

export default function RootLayoutProvider({ children }: Props) {
  useEffect(() => {
    registerAttestationProvider();
    migrateStorage(storage);
    settleInterruptedMeals();
    pruneExpiredMealPhotos();
    void configurePurchases();
    void refreshEntitlementFromServer().catch(() => undefined);
    const stopAutoSync = startCloudAutoSync();
    const stopUpdates = startUpdates();
    const stopNotifications = startNotifications();
    const stopHealth = startHealth();
    const stopWidgets = startWidgets();
    const stopMinVersion = startMinVersionCheck();
    const stopTextMealQueue = startTextMealQueue();
    const stopPauseWatcher = startPlanPauseWatcher();
    const stopFamilySync = startFamilySync();
    return () => {
      stopAutoSync();
      stopMinVersion();
      stopUpdates();
      stopNotifications();
      stopHealth();
      stopWidgets();
      stopTextMealQueue();
      stopFamilySync();
      stopPauseWatcher();
    };
  }, []);

  return (
    <AnalyticsProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <KeyboardProvider>
            <ThemeProvider>
              <BottomSheetModalProvider>
                <WorkoutSessionProvider>
                  <OnboardingContextProvider>
                    <SplashScreenController>
                      <ThemedStatusBar />
                      <AppErrorBoundary>
                        <UpdateRequiredGate>{children}</UpdateRequiredGate>
                      </AppErrorBoundary>
                      <ActiveWorkoutModal />
                      <WorkoutCompletedModal />
                      <AuthPromptHost />
                      <ToastProvider />
                      <PortalHost />
                    </SplashScreenController>
                  </OnboardingContextProvider>
                </WorkoutSessionProvider>
              </BottomSheetModalProvider>
            </ThemeProvider>
          </KeyboardProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </AnalyticsProvider>
  );
}
