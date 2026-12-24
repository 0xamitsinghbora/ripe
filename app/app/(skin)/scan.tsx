import { CameraIcon, ImageIcon } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import SkinIngredientResult from "@/components/skin/SkinIngredientResult";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ErrorBanner from "@/components/ui/ErrorBanner";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import useSkin from "@/lib/skin/useSkin";
import useSkinScan from "@/lib/skin/useSkinScan";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const SAMPLE_INCI =
  "Aqua, Glycerin, Niacinamide, Salicylic Acid, Cetearyl Alcohol, Fragrance (Parfum), Panthenol, Ceramide NP";

/**
 * Offline INCI ingredient checker: paste any product label to check fragrance,
 * essential oils, drying alcohols, maternity cautions, and routine overlaps.
 */
export default function SkinScanScreen() {
  const { color } = useColors();
  const { isPaid } = useEntitlementState();
  const { concerns, maternity, extras, ownedProducts, routine } = useSkin();
  const combinedActiveKeys = [
    ...new Set([
      ...routine.activeKeys,
      ...ownedProducts.map((p) => p.activeKey).filter((k): k is string => Boolean(k)),
    ]),
  ];
  const scan = useSkinScan({
    concerns,
    maternity,
    fragranceFree: extras.fragranceFree,
    routineActiveKeys: combinedActiveKeys,
  });

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <Surface padding="md" style={styles.inputCard}>
            <Text variant="subhead" tone="textSecondary">
              Photograph the back of a bottle or paste a comma-separated ingredient list. Pasted
              text works completely offline.
            </Text>
            {scan.isScanning ? (
              <View style={styles.loading}>
                <ActivityIndicator color={color("accent")} />
                <Text variant="caption" tone="textSecondary">
                  Reading ingredient label…
                </Text>
              </View>
            ) : (
              <View style={styles.chipRow}>
                <Chip
                  compact
                  label="Scan label"
                  icon={<CameraIcon size={14} color={color("text")} />}
                  accessibilityRole="button"
                  onPress={() => {
                    void scan.scanBottlePhoto("camera");
                  }}
                />
                <Chip
                  compact
                  label="Upload photo"
                  icon={<ImageIcon size={14} color={color("text")} />}
                  accessibilityRole="button"
                  onPress={() => {
                    void scan.scanBottlePhoto("library");
                  }}
                />
              </View>
            )}
            <TextInput
              label="Ingredients"
              value={scan.rawText}
              onChangeText={scan.setRawText}
              placeholder="Aqua, Glycerin, Niacinamide..."
              multiline
              textAlignVertical="top"
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View style={styles.chipRow}>
              <Chip
                compact
                label="Try example"
                accessibilityRole="button"
                onPress={() => {
                  scan.setRawText(SAMPLE_INCI);
                  scan.analyzeText(SAMPLE_INCI);
                }}
              />
              {scan.rawText.length > 0 ? (
                <Chip
                  compact
                  label="Clear"
                  accessibilityRole="button"
                  onPress={scan.clear}
                />
              ) : null}
            </View>
            <Button
              onPress={() => {
                scan.analyzeText();
              }}
            >
              Check ingredients
            </Button>
          </Surface>

          {scan.error ? <ErrorBanner message={scan.error} /> : null}
          {scan.result ? <SkinIngredientResult analysis={scan.result} /> : null}
          {!isPaid ? (
            <ProUpgradeBanner
              feature="skin"
              reason="pro"
              variant="secondary"
              message="Photo label scanning uses your free preview quota. Pasting an ingredient list stays free and offline."
            />
          ) : null}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  inputCard: { gap: space.md },
  loading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    paddingVertical: space.sm,
  },
  input: { minHeight: 112 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
});
