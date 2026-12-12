import type { ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { DownloadIcon } from "lucide-react-native";
import EmptyState from "../ui/EmptyState";
import SafeArea from "../ui/SafeArea";
import { useTranslation } from "@/lib/i18n";
import useColors from "@/lib/ui/useColors";
import { storeUrl, useUpdateRequired } from "@/lib/updates/minVersion";

/** Blocks the app with a "please update" screen when this build is older than the server allows. */
export default function UpdateRequiredGate({ children }: { children: ReactNode }) {
  const required = useUpdateRequired();
  const { t } = useTranslation();
  const { color } = useColors();
  if (!required) return children;

  const url = storeUrl();
  return (
    <View style={[styles.fill, { backgroundColor: color("bg") }]}>
      <SafeArea style={styles.center}>
        <EmptyState
          icon={DownloadIcon}
          title={t("updateRequired.title")}
          message={t("updateRequired.message")}
          actionLabel={url ? t("updateRequired.action") : undefined}
          onAction={url ? () => void Linking.openURL(url) : undefined}
        />
      </SafeArea>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, justifyContent: "center" },
});
