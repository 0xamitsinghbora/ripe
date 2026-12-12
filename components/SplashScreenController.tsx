import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useFonts } from "expo-font";
import { SplashScreen } from "expo-router";
import { useEffect } from "react";
import { fontAssets } from "@/lib/ui/fonts";

type Props = {
  children: React.ReactNode;
};

/**
 * Hides the native splash once the app can render: after the brand fonts
 * (lib/ui/fonts) and the MaterialIcons font the Android tab bar draws its
 * icons from — if the tabs mount before it has loaded, every tab icon comes
 * out blank on first launch.
 */
export function SplashScreenController({ children }: Props) {
  const [loaded, error] = useFonts({ ...MaterialIcons.font, ...fontAssets });
  const ready = loaded || error !== null;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  return ready ? <>{children}</> : null;
}
