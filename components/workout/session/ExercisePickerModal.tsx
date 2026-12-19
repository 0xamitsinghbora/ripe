import { DumbbellIcon, PlusIcon, SearchXIcon } from "lucide-react-native";
import { useState } from "react";
import { FlatList, ScrollView, StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import EmptyState from "@/components/ui/EmptyState";
import FullScreenModal from "@/components/ui/FullScreenModal";
import IconTile from "@/components/ui/IconTile";
import ModalHeader from "@/components/ui/ModalHeader";
import PressableRow from "@/components/ui/PressableRow";
import SearchField from "@/components/ui/SearchField";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  EQUIPMENT_TYPES,
  EXERCISE_CATALOG,
  MUSCLE_GROUPS,
  type CatalogExercise,
  type EquipmentType,
  type MuscleGroup,
} from "@/lib/workout/workoutCatalog";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: CatalogExercise) => void;
};

/** Pick an exercise: search, or narrow by muscle and equipment. */
export default function ExercisePickerModal({ visible, onClose, onSelect }: Props) {
  return (
    <FullScreenModal
      modalVisible={visible}
      setModalVisible={(open) => {
        if (!open) onClose();
      }}
    >
      {visible ? <Picker onClose={onClose} onSelect={onSelect} /> : null}
    </FullScreenModal>
  );
}

function Picker({ onClose, onSelect }: Omit<Props, "visible">) {
  const { color } = useColors();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup>("All");
  const [equipment, setEquipment] = useState<EquipmentType>("All");
  const words = query.trim().toLowerCase();
  const found = EXERCISE_CATALOG.filter(
    (ex) =>
      (!words || [ex.name, ex.muscleGroup, ex.equipment].some((text) => text.toLowerCase().includes(words))) &&
      (muscle === "All" || ex.muscleGroup === muscle) &&
      (equipment === "All" || ex.equipment === equipment),
  );

  return (
    <View style={styles.flex}>
      <ModalHeader title="Add exercise" onClose={onClose} />
      <View style={styles.filters}>
        <SearchField value={query} onChange={setQuery} placeholder="Search exercises" />
        <Filter options={MUSCLE_GROUPS} all="All muscles" value={muscle} onChange={setMuscle} />
        <Filter options={EQUIPMENT_TYPES} all="Any equipment" value={equipment} onChange={setEquipment} />
      </View>
      <FlatList
        data={found}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => (
          <PressableRow
            feedback="selection"
            accessibilityRole="button"
            accessibilityLabel={`Add ${item.name}`}
            onPress={() => {
              onClose();
              onSelect(item);
            }}
            style={[
              styles.row,
              { backgroundColor: color("surface"), borderTopColor: color("border") },
              index === 0 ? styles.first : styles.line,
              index === found.length - 1 && styles.last,
            ]}
          >
            <IconTile family="train" icon={DumbbellIcon} size={40} />
            <View style={styles.flex}>
              <Text weight="600" numberOfLines={2}>
                {item.name}
              </Text>
              <Text variant="caption" tone="textSecondary">
                {`${item.muscleGroup} · ${item.equipment}`}
              </Text>
            </View>
            <PlusIcon size={20} color={color("textSecondary")} />
          </PressableRow>
        )}
        ListEmptyComponent={
          <EmptyState icon={SearchXIcon} title="No matches" message="Try another word, or fewer filters." />
        }
      />
    </View>
  );
}

function Filter<T extends string>({
  options,
  all,
  value,
  onChange,
}: {
  options: readonly T[];
  /** What to call "All" in this row, so two rows of chips don't both start with the same word. */
  all: string;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.chips}
      contentContainerStyle={styles.chipsRow}
    >
      {options.map((option) => (
        <Chip
          key={option}
          label={option === "All" ? all : option}
          accessibilityRole="radio"
          selected={option === value}
          onPress={() => {
            onChange(option);
          }}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  filters: { gap: space.md, paddingTop: space.sm, paddingBottom: space.md },
  chips: { marginHorizontal: -space.lg },
  chipsRow: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: 2 },
  list: { paddingBottom: space["3xl"] },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  line: { borderTopWidth: 1 },
  first: { borderTopStartRadius: radius.lg, borderTopEndRadius: radius.lg },
  last: { borderBottomStartRadius: radius.lg, borderBottomEndRadius: radius.lg },
});
