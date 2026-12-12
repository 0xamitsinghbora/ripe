import React, { useState, useMemo } from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  FlatList,
  Modal,
} from "react-native";
import {
  SearchIcon,
  SearchXIcon,
  XIcon,
  DumbbellIcon,
  PlusIcon,
} from "lucide-react-native";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import useColors from "@/lib/ui/useColors";
import type { ColorName } from "@/lib/ui/getColor";
import { radius, space } from "@/lib/ui/tokens";

import {
  EXERCISE_CATALOG,
  MUSCLE_GROUPS,
  EQUIPMENT_TYPES,
  type CatalogExercise,
  type MuscleGroup,
  type EquipmentType,
} from "@/lib/workout/workoutCatalog";
import { useTranslation } from "@/lib/i18n";


type ColorFn = (name: ColorName, opacity?: number) => string;
type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: CatalogExercise) => void;
};

export default function ExercisePickerModal({ visible, onClose, onSelect }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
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
          <Text variant="title2">{t("session.addExercise")}</Text>
          <PressableScale feedback="light" hitSlop={6} accessibilityRole="button" accessibilityLabel={t("common.close")} onPress={onClose} style={styles.closeBtn}>
            <XIcon size={20} color={color("text")} />
          </PressableScale>
        </View>

        {/* Search Input */}
        <View style={styles.searchWrapper}>
          <SearchIcon size={18} color={color("textSecondary")} style={styles.searchIcon} />
          <TextInput
            placeholder={t("session.searchExercises")}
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
                  <Text variant="caption" weight={active ? "600" : "500"} color={active ? color("onAccent") : color("text")}>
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
                  <Text variant="caption" weight={active ? "600" : "500"} color={active ? color("onAccent") : color("textSecondary")}>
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
          contentContainerStyle={styles.listContainer}
          renderItem={({ item }) => (
            <PressableScale feedback="selection" scaleTo={0.985} style={styles.exerciseItem} onPress={() => { handleSelect(item); }}>
              <View style={styles.exerciseIconContainer}>
                <DumbbellIcon size={20} strokeWidth={1.75} color={color("textSecondary")} />
              </View>

              <View style={styles.exerciseInfo}>
                <Text variant="body" numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="subhead" tone="textSecondary" numberOfLines={1}>
                  {item.muscleGroup} · {item.equipment}
                </Text>
              </View>

              <View style={styles.addBtn}>
                <PlusIcon size={18} color={color("onAccent")} />
              </View>
            </PressableScale>
          )}
          ListEmptyComponent={
            <EmptyState
              icon={SearchXIcon}
              title={t("session.noMatches")}
              message={t("session.noMatchesMsg")}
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
    paddingTop: space.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color("fill"),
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
    borderRadius: radius.full,
    backgroundColor: color("fill"),
  },
  filterChipActive: {
    backgroundColor: color("accent"),
  },
  filterChipActiveSecondary: {
    backgroundColor: color("accent"),
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    paddingTop: 8,
  },
  exerciseItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    backgroundColor: color("surface"),
    borderRadius: radius.md,
    marginBottom: space.sm,
  },
  exerciseIconContainer: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: color("fill"),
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
    borderRadius: radius.sm,
    backgroundColor: color("accent", 0.15),
  },
  equipmentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: color("border"),
  },
  addBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: color("accent"),
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    paddingVertical: 40,
    alignItems: "center",
  },
  });
