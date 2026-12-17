import React, { useState, useMemo } from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  FlatList,
  Modal,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  SearchIcon,
  SearchXIcon,
  PlusIcon,
} from "lucide-react-native";
import EmptyState from "@/components/ui/EmptyState";
import ModalHeader from "@/components/ui/ModalHeader";
import PressableRow from "@/components/ui/PressableRow";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import useColors from "@/lib/ui/useColors";
import type { ColorName } from "@/lib/ui/getColor";
import { gutter, radius, space } from "@/lib/ui/tokens";

import {
  EXERCISE_CATALOG,
  MUSCLE_GROUPS,
  EQUIPMENT_TYPES,
  type CatalogExercise,
  type MuscleGroup,
  type EquipmentType,
} from "@/lib/workout/workoutCatalog";


type ColorFn = (name: ColorName, opacity?: number) => string;
type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: CatalogExercise) => void;
};

export default function ExercisePickerModal({ visible, onClose, onSelect }: Props) {
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  // Android shows this full screen, under the status bar; an iOS page sheet starts below it.
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "android" ? insets.top + space.sm : space.lg;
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
      <View style={[styles.container, { paddingTop: topPad }]}>
        <ModalHeader title="Add exercise" onClose={onClose} pillClose style={styles.header} />

        {/* Search Input */}
        <View style={styles.searchWrapper}>
          <View pointerEvents="none" style={styles.searchIconWrap}>
            <SearchIcon size={18} color={color("textSecondary")} />
          </View>
          <TextInput
            placeholder="Search exercises"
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
                <PressableScale
                  key={`mg-${mg}`}
                  feedback="selection"
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => { setSelectedMuscle(mg); }}
                >
                  <Text
                    variant="subhead"
                    weight={active ? "600" : "400"}
                    numberOfLines={1}
                    color={active ? color("bg") : color("text")}
                  >
                    {mg}
                  </Text>
                </PressableScale>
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
                <PressableScale
                  key={`eq-${eq}`}
                  feedback="selection"
                  style={[styles.filterChip, active && styles.filterChipActiveSecondary]}
                  onPress={() => { setSelectedEquipment(eq); }}
                >
                  <Text
                    variant="subhead"
                    weight={active ? "600" : "400"}
                    numberOfLines={1}
                    color={active ? color("bg") : color("textSecondary")}
                  >
                    {eq}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>

        {/* Exercises List */}
        <FlatList
          data={filteredExercises}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContainer,
            { paddingBottom: Math.max(40, insets.bottom + space.lg) },
          ]}
          // One grouped list, rows tint on press: a card per exercise was a wall of boxes.
          ItemSeparatorComponent={() => (
            <View style={styles.separatorWrap}>
              <View style={[styles.separator, { backgroundColor: color("border") }]} />
            </View>
          )}
          renderItem={({ item, index }) => (
            <PressableRow
              feedback="selection"
              accessibilityRole="button"
              accessibilityLabel={`Add exercise: ${item.name}`}
              style={[
                styles.exerciseItem,
                index === 0 && styles.firstItem,
                index === filteredExercises.length - 1 && styles.lastItem,
              ]}
              onPress={() => { handleSelect(item); }}
            >
              <View style={styles.exerciseInfo}>
                <Text variant="body" numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="subhead" tone="textSecondary" numberOfLines={1}>
                  {item.muscleGroup} · {item.equipment}
                </Text>
              </View>

              <PlusIcon size={22} strokeWidth={2} color={color("accent")} />
            </PressableRow>
          )}
          ListEmptyComponent={
            <EmptyState
              icon={SearchXIcon}
              title="No matches"
              message="No exercises match your search."
            />
          }
        />
      </View>
    </Modal>
  );
}

const makeStyles = (color: ColorFn) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color("bg"),
  },
  header: {
    paddingHorizontal: gutter,
    paddingBottom: space.md,
  },
  searchWrapper: {
    paddingHorizontal: gutter,
    marginBottom: space.md,
    position: "relative",
  },
  searchIconWrap: {
    position: "absolute",
    left: gutter + space.lg,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    zIndex: 1,
  },
  searchInput: {
    paddingLeft: 32,
  },
  filterSection: {
    marginBottom: space.sm,
  },
  filterScroll: {
    paddingHorizontal: gutter,
    gap: space.sm,
  },
  filterChip: {
    minHeight: 36,
    justifyContent: "center",
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    backgroundColor: color("fill"),
  },
  filterChipActive: {
    backgroundColor: color("text"),
  },
  filterChipActiveSecondary: {
    backgroundColor: color("text"),
  },
  listContainer: {
    paddingHorizontal: gutter,
    paddingTop: space.sm,
  },
  exerciseItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 64,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    backgroundColor: color("surface"),
  },
  firstItem: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  lastItem: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  separatorWrap: {
    backgroundColor: color("surface"),
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: space.lg,
  },
  exerciseInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  });
