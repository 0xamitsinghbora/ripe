import type { Router } from "expo-router";

/** Back to Today: closes what's over the tabs, or switches tab when nothing is. */
export default function goHome(router: Router): void {
  if (router.canDismiss()) router.dismissTo("/app");
  else router.navigate("/app/(tabs)");
}
