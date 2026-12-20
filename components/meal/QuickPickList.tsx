import { CheckIcon, PlusIcon, XIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import PressableRow from "@/components/ui/PressableRow";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import type { QuickPick } from "@/lib/meal/quickPicks";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatInteger } from "@/shared/math";

type Props<T extends QuickPick> = {
  title: string;
  picks: T[];
  picked: ReadonlySet<string>;
  onToggle: (pick: QuickPick) => void;
  /** Adds a button that takes the row out of the list for good ("Remove from favourites"). */
  remove?: { label: string; onPress: (pick: T) => void };
};

/** Foods and meals to tick into the basket. Nothing when there are none. */
export default function QuickPickList<T extends QuickPick>({ title, picks, picked, onToggle, remove }: Props<T>) {
  const { color } = useColors();
  if (picks.length === 0) return null;
  return (
    <ListSection title={title}>
      {picks.map((pick) => {
        const isPicked = picked.has(pick.id);
        const meta = `${pick.meta} · ${formatInteger(pick.kcal)}\u00A0kcal`;
        const Glyph = isPicked ? CheckIcon : PlusIcon;
        return (
          <View key={pick.id} style={styles.line}>
            <PressableRow
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isPicked }}
              accessibilityLabel={`${pick.name}, ${meta}`}
              feedback="selection"
              onPress={() => {
                onToggle(pick);
              }}
              style={styles.row}
            >
              <View style={styles.text}>
                <Text weight="600" numberOfLines={2}>
                  {pick.name}
                </Text>
                <Text variant="caption" tone="textSecondary" numeric>
                  {meta}
                </Text>
              </View>
              <View style={[styles.toggle, { backgroundColor: color(isPicked ? "accent" : "fill") }]}>
                <Glyph size={18} strokeWidth={2.4} color={color(isPicked ? "onAccent" : "text")} />
              </View>
            </PressableRow>
            {remove ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`${remove.label}: ${pick.name}`}
                onPress={() => {
                  remove.onPress(pick);
                }}
                style={styles.remove}
              >
                <XIcon size={18} color={color("textTertiary")} />
              </PressableScale>
            ) : null}
          </View>
        );
      })}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center" },
  row: {
    flex: 1,
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: 10,
    paddingHorizontal: space.lg,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  toggle: { width: 36, height: 36, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginEnd: space.xs },
});
