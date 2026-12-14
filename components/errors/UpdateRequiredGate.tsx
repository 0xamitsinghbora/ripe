import type { ReactNode } from "react";
import { Linking } from "react-native";
import { DownloadIcon } from "lucide-react-native";
import { CenteredErrorScreen } from "./ErrorFallback";
import { storeUrl, useUpdateRequired } from "@/lib/updates/minVersion";

/** Blocks the app with a "please update" screen when this build is older than the server allows. */
export default function UpdateRequiredGate({ children }: { children: ReactNode }) {
  const required = useUpdateRequired();
  if (!required) return children;

  const url = storeUrl();
  return (
    <CenteredErrorScreen
      icon={DownloadIcon}
      title="Update Ripe"
      message="This version of Ripe is no longer supported. Update to keep logging."
      actionLabel={url ? "Update now" : undefined}
      onAction={url ? () => void Linking.openURL(url) : undefined}
    />
  );
}
