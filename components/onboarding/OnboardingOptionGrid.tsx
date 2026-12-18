import { ScrollView, StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export type GridOption = {
  key: string;
  title: string;
  subtitle?: string;
  accessibilityLabel?: string;
};

type Props = {
  options: GridOption[];
  selectedKey?: string;
  onSelect: (key: string) => void;
  columns?: 2 | 3;
  /** Caps height and enables internal scrolling for long lists like 25 upcoming months. */
  maxHeight?: number;
};

/**
 * Bold, even-width tile grid for month/date selection in the thumb zone.
 * Chunked into rows so partial final rows keep identical tile widths.
 */
export default function OnboardingOptionGrid({
  options,
  selectedKey,
  onSelect,
  columns = 3,
  maxHeight,
}: Props) {
  const { color } = useColors();

  const rows: (GridOption | null)[][] = [];
  for (let i = 0; i < options.length; i += columns) {
    const slice: (GridOption | null)[] = options.slice(i, i + columns);
    while (slice.length < columns) slice.push(null);
    rows.push(slice);
  }

  const grid = (
    <View style={styles.rows} accessibilityRole="radiogroup">
      {rows.map((row, rowIndex) => (
        <View key={`row-${rowIndex}`} style={styles.row}>
          {row.map((item, colIndex) => {
            if (!item) {
              return <View key={`empty-${rowIndex}-${colIndex}`} style={styles.cell} />;
            }
            const isSelected = item.key === selectedKey;
            return (
              <PressableScale
                key={item.key}
                feedback="selection"
                onPress={() => {
                  onSelect(item.key);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={item.accessibilityLabel ?? (item.subtitle ? `${item.title} ${item.subtitle}` : item.title)}
                style={[
                  styles.cell,
                  styles.tile,
                  {
                    backgroundColor: isSelected ? color("accent") : color("surface"),
                    borderColor: isSelected ? color("accent") : color("border", 0.65),
                  },
                ]}
              >
                <Text
                  variant="headline"
                  weight="600"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={{ color: isSelected ? color("onAccent") : color("text") }}
                >
                  {item.title}
                </Text>
                {item.subtitle ? (
                  <Text
                    variant="caption"
                    numberOfLines={1}
                    style={{
                      color: isSelected ? color("onAccent", 0.8) : color("textSecondary"),
                    }}
                  >
                    {item.subtitle}
                  </Text>
                ) : null}
              </PressableScale>
            );
          })}
        </View>
      ))}
    </View>
  );

  if (maxHeight !== undefined) {
    return (
      <ScrollView
        style={{ maxHeight }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        {grid}
      </ScrollView>
    );
  }

  return grid;
}

const styles = StyleSheet.create({
  rows: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    gap: space.sm,
  },
  cell: {
    flex: 1,
  },
  tile: {
    minHeight: 60,
    borderRadius: radius.lg,
    ...continuousCurve,
    borderWidth: 1.5,
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
});
