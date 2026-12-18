import type { ComponentProps } from "react";
import { TriangleAlertIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import EmptyState from "../ui/EmptyState";
import SafeArea from "../ui/SafeArea";
import Surface from "../ui/Surface";
import { gutter } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export function CenteredErrorScreen(props: ComponentProps<typeof EmptyState>) {
  const { color } = useColors();
  return (
    <View style={[styles.fill, { backgroundColor: color("bg") }]}>
      <SafeArea style={styles.center}>
        <Surface tone="raised" padding="lg">
          <EmptyState {...props} />
        </Surface>
      </SafeArea>
    </View>
  );
}

type Props = {
  /** Clears the error and renders the children again. */
  onRetry: () => void;
};

/** What a crashed screen shows instead of a white screen: a short apology and a retry. */
export default function ErrorFallback({ onRetry }: Props) {
  return (
    <CenteredErrorScreen
      icon={TriangleAlertIcon}
      title="Something went wrong"
      message="This screen hit an error. Your data is safe. Try again."
      actionLabel="Try again"
      onAction={onRetry}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: gutter,
  },
});
