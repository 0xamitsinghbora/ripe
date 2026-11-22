import { StyleSheet, View } from "react-native";
import getColor from "@/lib/ui/getColor";
import ScannerRect from "@/components/ui/ScannerRect";
import Text from "@/components/ui/Text";

export default function PhotoOverlay() {
  return (
    <View style={styles.container}>
      <View style={styles.target}>
        <ScannerRect />
      </View>

      {/*
        Steers users toward single raw ingredients, which is where the pipeline is
        accurate: one unambiguous USDA row and a weight they can actually measure.
        Cooked dishes still work, but only as an estimate assembled from a typical
        recipe.
      */}
      <Text size="14" weight="500" color={getColor("white")} style={styles.hint}>
        Scan one raw ingredient for best accuracy
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  target: {
    width: "90%",
    height: "90%",
  },
  hint: {
    position: "absolute",
    bottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: getColor("black", 0.55),
    textAlign: "center",
  },
});
