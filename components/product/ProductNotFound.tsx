import { CameraIcon, PencilIcon, ScanBarcodeIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import PressableRow from "@/components/ui/PressableRow";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { spacedBarcode } from "@/lib/product/portions";
import { space } from "@/lib/ui/tokens";

type Props = {
  barcode: string;
  /** Known by name, but listed without its numbers. */
  productName?: string;
  onSnapLabel: () => void;
  onType: () => void;
  onScanAgain: () => void;
};

/** A pack we can't help with yet: two ways to add it, and back to the scanner. */
export default function ProductNotFound({ barcode, productName, onSnapLabel, onType, onScanAgain }: Props) {
  const row = (icon: LucideIcon, title: string, detail: string, onPress: () => void) => (
    <PressableRow accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={onPress} style={styles.row}>
      <IconTile family="neutral" icon={icon} />
      <View style={styles.text}>
        <Text weight="700">{title}</Text>
        <Text variant="caption" tone="textSecondary">
          {detail}
        </Text>
      </View>
    </PressableRow>
  );
  return (
    <>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.stack}>
          <Surface padding="lg" style={styles.card}>
            <IconTile family="neutral" icon={ScanBarcodeIcon} size={52} />
            <Text variant="title2" accessibilityRole="header">
              {productName ? `We don't have the numbers for ${productName}` : "We don't know this product yet"}
            </Text>
            <Text variant="subhead" tone="textSecondary" numeric>
              {`Code ${spacedBarcode(barcode)}. Add it once and this phone will find it next time.`}
            </Text>
          </Surface>
          <Surface padding="none" style={styles.rows}>
            {row(CameraIcon, "Snap the nutrition label", "We read the numbers for you", onSnapLabel)}
            {row(PencilIcon, "Type what it is", 'e.g. "chocolate protein bar"', onType)}
          </Surface>
        </View>
      </ScreenMainScrollView>
      <ScreenFooter shadow={false}>
        <Button size="lg" variant="secondary" onPress={onScanAgain} style={styles.again}>
          Scan again
        </Button>
      </ScreenFooter>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  card: { gap: space.md },
  rows: { paddingVertical: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  text: { flex: 1, minWidth: 0 },
  again: { flex: 1 },
});
