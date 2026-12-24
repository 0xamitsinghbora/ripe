import { CrownIcon } from "lucide-react-native";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * Inline upgrade banner shown when a user hits a Pro gate or exhausts free AI scans.
 */
export function ProUpgradeBanner({
  message,
  feature,
  reason = "quota",
  variant = "primary",
}: {
  message: string;
  feature?: string;
  reason?: string;
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const { color } = useColors();

  return (
    <Surface style={styles.banner}>
      <View style={styles.bannerHeader}>
        <CrownIcon size={18} color={color("text")} />
        <Text weight="600" style={styles.bannerText}>
          {message}
        </Text>
      </View>
      <Button
        variant={variant}
        onPress={() => {
          router.push({
            pathname: "/app/(settings)/pro",
            params: { reason, ...(feature ? { feature } : {}) },
          });
        }}
      >
        See Ripe Pro
      </Button>
    </Surface>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: space.md,
  },
  bannerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  bannerText: {
    flex: 1,
    minWidth: 0,
  },
});
