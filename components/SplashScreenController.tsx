import { SplashScreen } from "expo-router";
import { useEffect } from "react";

type Props = {
  children: React.ReactNode;
};

/**
 * Hides the native splash once the app can render. The UI uses the system font
 * (Roboto / SF Pro), so there are no fonts to wait for.
 */
export function SplashScreenController({ children }: Props) {
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return <>{children}</>;
}
