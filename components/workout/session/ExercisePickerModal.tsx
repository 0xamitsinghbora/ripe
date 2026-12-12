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
  XIcon,
  PlusIcon,
} from "lucide-react-native";
import EmptyState from "@/components/ui/EmptyState";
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
                  <Text variant="subhead" weight={active ? "600" : "400"} color={active ? color("bg") : color("text")}>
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
                  <Text variant="subhead" weight={active ? "600" : "400"} color={active ? color("bg") : color("textSecondary")}>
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
              accessibilityLabel={`${t("session.addExercise")}: ${item.name}`}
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
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingBottom: space.md,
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
    paddingHorizontal: gutter,
    marginBottom: space.md,
    position: "relative",
  },
  searchIcon: {
    position: "absolute",
    left: gutter + space.lg,
    top: 15,
    zIndex: 1,
  },
  searchInput: {
    paddingLeft: 38,
  },
  filterSection: {
    marginBottom: space.sm,
  },
  filterScroll: {
    paddingHorizontal: gutter,
    gap: space.sm,
  },
  filterChip: {
    height: 36,
    justifyContent: "center",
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
    paddingBottom: 40,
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
    gap: 2,
  },
  });
