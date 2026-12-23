import { Redirect } from "expo-router";

/** Preserves existing deep links to Settings → Skin by forwarding to the Skin Sense hub. */
export default function SkinSettingsRedirect() {
  return <Redirect href="/app/(skin)" />;
}
