import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';
import { PrimaryButton } from './UI';
import { FoodItem } from '../types';

export interface FoodDetailsModalProps {
  visible: boolean;
  food?: FoodItem | null;
  onClose: () => void;
  onLog?: (food: FoodItem) => void;
}

export const FoodDetailsModal = React.memo(function FoodDetailsModal({
  visible,
  food,
  onClose,
  onLog
}: FoodDetailsModalProps) {
  const insets = useSafeAreaInsets();

  if (!visible || !food) return null;

  const renderMacroRow = (label: string, value: string | number, color: string) => (
    <View style={styles.macroRow}>
      <View style={styles.macroLabelGroup}>
        <View style={[styles.macroDot, { backgroundColor: color }]} />
        <Text style={styles.macroLabel}>{label}</Text>
      </View>
      <Text style={styles.macroValue}>{value}</Text>
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View
          style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom) }]}
          onStartShouldSetResponder={() => true}
        >
          <View style={styles.handleBar} />

          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={2}>
                {food.name || food.food_name || 'Food Details'}
              </Text>
              <Text style={styles.subtitle}>
                {food.quantity_display || 'Per 100g serving'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Feather name="x" size={22} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Nutritional Breakdown */}
          <View style={styles.nutritionCard}>
            {renderMacroRow('Calories', `${Math.round(food.calories || 0)} kcal`, Colors.turmeric)}
            {renderMacroRow('Protein', `${Math.round(food.protein || 0)} g`, Colors.curryLeaf)}
            {renderMacroRow('Carbs', `${Math.round(food.carbs || 0)} g`, Colors.turmeric)}
            {renderMacroRow('Fat', `${Math.round(food.fat || 0)} g`, Colors.clay)}
            {food.fibre !== undefined &&
              renderMacroRow('Fibre', `${Math.round(food.fibre || 0)} g`, Colors.secondary)}
          </View>

          {onLog && (
            <View style={{ marginTop: Spacing.md }}>
              <PrimaryButton
                label="Log This Food"
                onPress={() => {
                  onClose();
                  onLog(food);
                }}
              />
            </View>
          )}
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
    marginBottom: 16
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md
  },
  title: {
    ...Typography.serifTitle,
    fontSize: 22,
    color: Colors.ink
  },
  subtitle: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 4
  },
  nutritionCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.md,
    borderWidth: 0.5,
    borderColor: Colors.border
  },
  macroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  macroLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  macroDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8
  },
  macroLabel: {
    ...Typography.sansBody,
    color: Colors.onSurface
  },
  macroValue: {
    ...Typography.labelLg,
    color: Colors.ink
  }
});
