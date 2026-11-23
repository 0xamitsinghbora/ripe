import { StyleSheet, View } from "react-native";
import ScannerRect from "@/components/ui/ScannerRect";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  /** Barcode mode draws a short wide frame instead of the square food frame. */
  variant?: "food" | "barcode";
};

export default function PhotoOverlay({ variant = "food" }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const barcode = variant === "barcode";

  return (
    <View style={styles.container}>
      <View style={barcode ? styles.barcodeTarget : styles.target}>
        <ScannerRect size={barcode ? 36 : 48} borderWidth={4} borderRadius={radius.lg} />
      </View>

      {/*
        Food: steers users toward single raw ingredients, which is where the
        pipeline is accurate (one unambiguous USDA row, a weight they can
        measure). Cooked dishes still work, as an estimate from a typical recipe.
      */}
      <Text
        variant="subhead"
        color={color("white")}
        style={[styles.hint, { backgroundColor: color("black", 0.5) }]}
      >
        {t(barcode ? "camera.barcodeHint" : "camera.foodHint")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: space.lg,
  },
  target: {
    width: "82%",
    aspectRatio: 0.9,
    maxHeight: "88%",
  },
  barcodeTarget: {
    width: "82%",
    height: 160,
  },
  hint: {
    position: "absolute",
    bottom: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    overflow: "hidden",
    textAlign: "center",
  },
});
