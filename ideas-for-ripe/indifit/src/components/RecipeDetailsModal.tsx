import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';
import { Recipe } from '../types';

export interface RecipeDetailsModalProps {
  visible: boolean;
  recipe?: Recipe | null;
  onClose: () => void;
  onEdit?: (recipe: Recipe) => void;
  onDelete?: (recipe: Recipe) => void;
}

export const RecipeDetailsModal = React.memo(function RecipeDetailsModal({
  visible,
  recipe,
  onClose,
  onEdit,
  onDelete
}: RecipeDetailsModalProps) {
  const insets = useSafeAreaInsets();

  if (!visible || !recipe) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View
          style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom) }]}
          onStartShouldSetResponder={() => true}
        >
          <View style={styles.handleBar} />

          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>
              {recipe.name || 'Recipe'}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Feather name="x" size={22} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Macros Summary */}
          <View style={styles.macroCard}>
            <View style={styles.macroItem}>
              <Text style={styles.macroVal}>{Math.round(recipe.calories || 0)}</Text>
              <Text style={styles.macroLbl}>kcal</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.macroItem}>
              <Text style={styles.macroVal}>{Math.round(recipe.protein || 0)}g</Text>
              <Text style={styles.macroLbl}>Protein</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.macroItem}>
              <Text style={styles.macroVal}>{Math.round(recipe.carbs || 0)}g</Text>
              <Text style={styles.macroLbl}>Carbs</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.macroItem}>
              <Text style={styles.macroVal}>{Math.round(recipe.fat || 0)}g</Text>
              <Text style={styles.macroLbl}>Fat</Text>
            </View>
          </View>

          {/* Ingredients */}
          <Text style={styles.sectionTitle}>Ingredients</Text>
          <ScrollView style={styles.ingredientsList}>
            {recipe.ingredients?.map((ing, idx) => (
              <View key={idx} style={styles.ingredientRow}>
                <Text style={styles.ingredientName}>{ing.name}</Text>
                <Text style={styles.ingredientQty}>{ing.quantity_display || `${ing.quantity_grams}g`}</Text>
              </View>
            ))}
          </ScrollView>

          {/* Actions */}
          <View style={styles.actionButtons}>
            {onEdit && (
              <TouchableOpacity
                style={styles.editBtn}
                onPress={() => {
                  onClose();
                  onEdit(recipe);
                }}
              >
                <Feather name="edit-2" size={16} color={Colors.primaryContainer} style={{ marginRight: 6 }} />
                <Text style={styles.editBtnText}>Edit</Text>
              </TouchableOpacity>
            )}

            {onDelete && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => {
                  onClose();
                  onDelete(recipe);
                }}
              >
                <Feather name="trash-2" size={16} color={Colors.error} style={{ marginRight: 6 }} />
                <Text style={styles.deleteBtnText}>Delete</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
});

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.card,
    borderTopRightRadius: Radius.card,
    paddingHorizontal: Spacing.md,
    paddingTop: 12
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.outlineVariant,
    alignSelf: 'center',
    marginBottom: 12
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md
  },
  title: {
    ...Typography.serifTitle,
    fontSize: 22,
    color: Colors.ink,
    flex: 1
  },
  macroCard: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    paddingVertical: 12,
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginBottom: Spacing.md
  },
  macroItem: {
    alignItems: 'center'
  },
  macroVal: {
    ...Typography.labelLg,
    color: Colors.clay
  },
  macroLbl: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 2
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: Colors.outlineVariant
  },
  sectionTitle: {
    ...Typography.labelSm,
    color: Colors.textMuted,
    marginBottom: 8
  },
  ingredientsList: {
    maxHeight: 180,
    marginBottom: Spacing.md
  },
  ingredientRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.outlineVariant
  },
  ingredientName: {
    ...Typography.serifDish,
    fontSize: 14,
    color: Colors.onSurface
  },
  ingredientQty: {
    ...Typography.sansCaption,
    color: Colors.textMuted
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8
  },
  editBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: Colors.primaryContainer,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center'
  },
  editBtnText: {
    ...Typography.sansButton,
    color: Colors.primaryContainer
  },
  deleteBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radius.button,
    backgroundColor: Colors.errorContainer,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center'
  },
  deleteBtnText: {
    ...Typography.sansButton,
    color: Colors.error
  }
});
