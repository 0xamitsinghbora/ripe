import { TriangleAlertIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import EmptyState from "../ui/EmptyState";
import SafeArea from "../ui/SafeArea";
import { useTranslation } from "@/lib/i18n";
import useColors from "@/lib/ui/useColors";

type Props = {
  /** Clears the error and renders the children again. */
  onRetry: () => void;
};

/** What a crashed screen shows instead of a white screen: a short apology and a retry. */
export default function ErrorFallback({ onRetry }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  return (
    <View style={[styles.fill, { backgroundColor: color("bg") }]}>
      <SafeArea style={styles.center}>
        <EmptyState
          icon={TriangleAlertIcon}
          title={t("errorBoundary.title")}
          message={t("errorBoundary.message")}
          actionLabel={t("errorBoundary.retry")}
          onAction={onRetry}
        />
      </SafeArea>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, justifyContent: "center" },
});
