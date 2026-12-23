import { useRouter } from "expo-router";
import { ChevronRightIcon, DropletsIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import { skinSettingsValue } from "@/lib/skin/skinSettingsValue";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import type { ProfileData } from "@/shared/domain";

/** Prominent Skin Sense entry card surfaced on the You tab (FR-11). */
export default function SkinProfileCard({ data }: { data: ProfileData | undefined }) {
  const router = useRouter();
  const { isPaid } = useEntitlementState();
  const { color } = useColors();
  const water = useColorFamily("water");
  const concerns = data?.skinConcerns;
  const hasConcerns = (concerns?.length ?? 0) > 0;

  const subtitle = hasConcerns
    ? isPaid
      ? `${skinSettingsValue(concerns)} · AM/PM routine & label check`
      : `${skinSettingsValue(concerns)} · Tap to manage`
    : "Routine tracker, ingredient checker & nutrition links";

  return (
    <PressableScale
      onPress={() => {
        router.push("/app/(skin)");
      }}
      accessibilityRole="button"
      accessibilityLabel="Open Skin Sense"
    >
      <Surface padding="md" style={styles.card}>
        <View style={[styles.badge, { backgroundColor: water.tint }]}>
          <DropletsIcon size={20} color={water.ink} />
        </View>
        <View style={styles.copy}>
          <Text variant="subhead" weight="700">
            Skin Sense
          </Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
        <ChevronRightIcon size={18} color={color("textTertiary")} />
      </Surface>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
});
