import { DumbbellIcon, SearchXIcon } from "lucide-react-native";
import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import EmptyState from "@/components/ui/EmptyState";
import FullScreenModal from "@/components/ui/FullScreenModal";
import IconTile from "@/components/ui/IconTile";
import ModalHeader from "@/components/ui/ModalHeader";
import PressableRow from "@/components/ui/PressableRow";
import SearchField from "@/components/ui/SearchField";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatLoad } from "@/lib/workout/loads";
import { searchExercises, swapCandidates, type SwapChoice } from "@/lib/workout/swapCandidates";
import useSwapOptions from "./useSwapOptions";

const TODAY = "Just today";
const ALWAYS = "Always";

type Props = {
  /** The exercise being replaced; null keeps the modal closed. */
  from: { exerciseId: string; exerciseName: string; weightKg?: number } | null;
  /** Whether the plan or routine it came from can be changed too. */
  canKeep: boolean;
  /** A workout without equipment stays one: only suggest moves that need none. */
  noEquipment?: boolean;
  onClose: () => void;
  onSwap: (choice: SwapChoice, always: boolean) => void;
};

/** TR-09: other exercises for the same muscles, or any exercise by name. */
export default function SwapExerciseModal({ from, canKeep, noEquipment, onClose, onSwap }: Props) {
  return (
    <FullScreenModal
      modalVisible={from !== null}
      setModalVisible={(open) => {
        if (!open) onClose();
      }}
    >
      {from ? <SwapList from={from} canKeep={canKeep} noEquipment={noEquipment} onClose={onClose} onSwap={onSwap} /> : null}
    </FullScreenModal>
  );
}

function SwapList({ from, canKeep, noEquipment, onClose, onSwap }: Props & { from: NonNullable<Props["from"]> }) {
  const { color } = useColors();
  const unit = useWeightUnit();
  const options = useSwapOptions();
  const [query, setQuery] = useState("");
  const [isAlways, setIsAlways] = useState(false);
  const searching = query.trim().length > 0;
  const choices = searching
    ? searchExercises(query).filter((c) => c.exerciseId !== from.exerciseId)
    : swapCandidates(from, { ...options, ...(noEquipment && { equipment: ["bodyweight"] }), weightKg: from.weightKg });

  return (
    <View style={styles.flex}>
      <ModalHeader title={`Swap ${from.exerciseName}`} onClose={onClose} />
      <View style={styles.search}>
        <SearchField value={query} onChange={setQuery} placeholder="Search all exercises" />
      </View>
      <FlatList
        data={choices}
        keyExtractor={(c) => c.exerciseId}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          searching || choices.length === 0 ? null : (
            <Text variant="overline" tone="textSecondary" style={styles.label}>
              {noEquipment ? "Same muscles · no equipment" : "Same muscles · your equipment"}
            </Text>
          )
        }
        ItemSeparatorComponent={() => <View style={[styles.line, { backgroundColor: color("border") }]} />}
        renderItem={({ item, index }) => (
          <PressableRow
            feedback="selection"
            accessibilityRole="button"
            accessibilityLabel={`${item.exerciseName}, ${item.reason}`}
            onPress={() => {
              onSwap(item, canKeep && isAlways);
            }}
            style={[
              styles.row,
              { backgroundColor: color("surface") },
              index === 0 && styles.first,
              index === choices.length - 1 && styles.last,
            ]}
          >
            <IconTile family="train" icon={DumbbellIcon} size={40} />
            <View style={styles.text}>
              <Text weight="600" numberOfLines={2}>
                {item.exerciseName}
              </Text>
              <Text variant="caption" tone="textSecondary" numberOfLines={2}>
                {item.startingWeightKg > 0
                  ? `${item.reason} · start near ${formatLoad(item.startingWeightKg, unit)}`
                  : item.reason}
              </Text>
            </View>
          </PressableRow>
        )}
        ListEmptyComponent={
          <EmptyState
            icon={SearchXIcon}
            title={searching ? `No results for "${query.trim()}"` : "Nothing close enough"}
            message={
              searching
                ? "Try a muscle, like chest, or a piece of equipment."
                : "No exercise for the same muscles fits your equipment and joints. Search for any other one above."
            }
          />
        }
      />
      {canKeep ? (
        <View style={styles.keep}>
          <SegmentedControl
            options={[TODAY, ALWAYS]}
            selectedOption={isAlways ? ALWAYS : TODAY}
            onChange={(label) => {
              setIsAlways(label === ALWAYS);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: { paddingVertical: space.md, paddingHorizontal: space.xs },
  list: { paddingHorizontal: space.xs, paddingBottom: space["2xl"] },
  label: { paddingBottom: space.sm },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  first: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  last: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  line: { height: 1 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  keep: { paddingVertical: space.md, paddingHorizontal: space.xs },
});
