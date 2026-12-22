import { StyleSheet, useWindowDimensions, View } from "react-native";
import type { BodyFacts, LookKey } from "@/shared/body/assessBody";
import { getAvatar } from "@/lib/body/avatars";
import FilledImage from "./FilledImage";
import PictureCard from "./PictureCard";
import { clamp } from "@/shared/math";

type Props = {
  data: BodyFacts;
  selected?: LookKey;
  onSelect: (key: LookKey) => void;
};

/** Leanest first, in kind everyday words. The keys never reach the screen. */
const ROWS: { key: LookKey; label: string }[][] = [
  [
    { key: "ultra_lean", label: "Very lean" },
    { key: "lean", label: "Lean" },
    { key: "fit", label: "Toned" },
  ],
  [
    { key: "average", label: "Average" },
    { key: "obese", label: "Soft" },
    { key: "severely_obese", label: "Fuller" },
  ],
];

/** Pictures to point at: which body is closest to yours? */
export default function LookGrid({ data, selected, onSelect }: Props) {
  const sex = data.sex ?? "male";
  const { height } = useWindowDimensions();
  // Both rows and their names on one screen, down to a 640 dp tall phone.
  const picture = { height: Math.round(clamp(height * 0.2, 112, 160)) };
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {ROWS.map((row) => (
        <View key={row[0].key} style={styles.row}>
          {row.map(({ key, label }) => (
            <PictureCard
              key={key}
              label={label}
              selected={key === selected}
              onPress={() => {
                onSelect(key);
              }}
            >
              <FilledImage source={getAvatar(sex, key, "never").source} style={[styles.picture, picture]} />
            </PictureCard>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 10 },
  row: { flexDirection: "row", gap: 10 },
  picture: { width: "100%" },
});
