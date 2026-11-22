import React, { useState, useMemo } from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  TouchableOpacity,
  FlatList,
  Modal,
} from "react-native";
import {
  SearchIcon,
  XIcon,
  DumbbellIcon,
  PlusIcon,
} from "lucide-react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import TextInput from "@/components/ui/TextInput";
import Card from "@/components/ui/Card";
import getColor from "@/lib/ui/getColor";
import {
  EXERCISE_CATALOG,
  MUSCLE_GROUPS,
  EQUIPMENT_TYPES,
  type CatalogExercise,
  type MuscleGroup,
  type EquipmentType,
} from "@/lib/workout/workoutCatalog";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: CatalogExercise) => void;
};

export default function ExercisePickerModal({ visible, onClose, onSelect }: Props) {
  const [search, setSearch] = useState("");
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup>("All");
  const [selectedEquipment, setSelectedEquipment] = useState<EquipmentType>("All");

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXERCISE_CATALOG.filter((ex) => {
      const matchesQuery =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscleGroup.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q);

      const matchesMuscle =
        selectedMuscle === "All" || ex.muscleGroup === selectedMuscle;

      const matchesEquipment =
        selectedEquipment === "All" || ex.equipment === selectedEquipment;

      return matchesQuery && matchesMuscle && matchesEquipment;
    });
  }, [search, selectedMuscle, selectedEquipment]);

  const handleSelect = (exercise: CatalogExercise) => {
    onSelect(exercise);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Title size="20">Add Exercise</Title>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <XIcon size={20} color={getColor("foreground")} />
          </TouchableOpacity>
        </View>

        {/* Search Input */}
        <View style={styles.searchWrapper}>
          <SearchIcon size={18} color={getColor("mutedForeground")} style={styles.searchIcon} />
          <TextInput
            placeholder="Search exercises by name, muscle, equipment..."
            value={search}
            onChangeText={setSearch}
            style={styles.searchInput}
          />
        </View>

        {/* Filter Chips: Muscle Groups */}
        <View style={styles.filterSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
            {MUSCLE_GROUPS.map((mg) => {
              const active = selectedMuscle === mg;
              return (
                <TouchableOpacity
                  key={`mg-${mg}`}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setSelectedMuscle(mg)}
                >
                  <Text size="12" weight={active ? "600" : "500"} color={active ? getColor("onAccent") : getColor("foreground")}>
                    {mg}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Filter Chips: Equipment */}
        <View style={styles.filterSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
            {EQUIPMENT_TYPES.map((eq) => {
              const active = selectedEquipment === eq;
              return (
                <TouchableOpacity
                  key={`eq-${eq}`}
                  style={[styles.filterChip, active && styles.filterChipActiveSecondary]}
                  onPress={() => setSelectedEquipment(eq)}
                >
                  <Text size="12" weight={active ? "600" : "500"} color={active ? getColor("onColor") : getColor("mutedForeground")}>
                    {eq}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Exercises List */}
        <FlatList
          data={filteredExercises}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContainer}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.exerciseItem} onPress={() => handleSelect(item)}>
              <View style={styles.exerciseIconContainer}>
                <DumbbellIcon size={20} color={getColor("primary")} />
              </View>

              <View style={styles.exerciseInfo}>
                <Text size="16" weight="600">
                  {item.name}
                </Text>
                <View style={styles.tagsRow}>
                  <View style={styles.muscleBadge}>
                    <Text size="10" weight="600" color={getColor("accent")}>
                      {item.muscleGroup}
                    </Text>
                  </View>
                  <View style={styles.equipmentBadge}>
                    <Text size="10" weight="500" color={getColor("mutedForeground")}>
                      {item.equipment}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.addBtn}>
                <PlusIcon size={18} color={getColor("onAccent")} />
              </View>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text size="14" color={getColor("mutedForeground")}>
                No exercises found matching your search.
              </Text>
            </View>
          }
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: getColor("background"),
    paddingTop: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: getColor("secondary"),
  },
  searchWrapper: {
    paddingHorizontal: 16,
    marginBottom: 10,
    position: "relative",
  },
  searchIcon: {
    position: "absolute",
    left: 28,
    top: 14,
    zIndex: 1,
  },
  searchInput: {
    paddingLeft: 38,
  },
  filterSection: {
    marginBottom: 8,
  },
  filterScroll: {
    paddingHorizontal: 16,
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: getColor("secondary"),
  },
  filterChipActive: {
    backgroundColor: getColor("primary"),
  },
  filterChipActiveSecondary: {
    backgroundColor: getColor("info"),
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    paddingTop: 8,
  },
  exerciseItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: getColor("base"),
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  exerciseIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: getColor("accent", 0.12),
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  exerciseInfo: {
    flex: 1,
  },
  tagsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  muscleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: getColor("accent", 0.15),
  },
  equipmentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: getColor("secondary"),
  },
  addBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: getColor("primary"),
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    paddingVertical: 40,
    alignItems: "center",
  },
});
