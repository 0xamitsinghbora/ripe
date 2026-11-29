import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
  StyleSheet
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';
import { swapMeal, confirmSwap } from '../services/api';
import { PrimaryButton } from './UI';
import { MealPlanItem, SwapOption } from '../types';

export interface SwapModalProps {
  visible: boolean;
  item?: MealPlanItem | null;
  userId: string;
  onClose: () => void;
  onSwapConfirmed: (mealPlanItemId: string, replacement: SwapOption) => void;
}

export const SwapModal = React.memo(function SwapModal({
  visible,
  item,
  userId,
  onClose,
  onSwapConfirmed
}: SwapModalProps) {
  const insets = useSafeAreaInsets();
  const [options, setOptions] = useState<SwapOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedOption, setSelectedOption] = useState<SwapOption | null>(null);
  const [isSwapping, setIsSwapping] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (visible && item && item.meal_plan_item_id && userId) {
      setLoading(true);
      setSelectedOption(null);
      swapMeal(userId, item.meal_plan_item_id)
        .then((res) => {
          if (isMounted) {
            setOptions(Array.isArray(res) ? res : res.options || []);
          }
        })
        .catch((err) => {
          console.log('[SwapModal] fetch options error:', err);
          if (isMounted) setOptions([]);
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [visible, item, userId]);

  const handleConfirm = useCallback(async () => {
    if (!item?.meal_plan_item_id || !selectedOption) return;

    setIsSwapping(true);
    try {
      await confirmSwap(userId, item.meal_plan_item_id, {
        food_id: selectedOption.food_id,
        quantity_grams: selectedOption.quantity_grams,
        quantity_display: selectedOption.quantity_display,
        quantity_unit: selectedOption.quantity_unit,
        explanation: selectedOption.explanation || 'Swapped by user'
      });
      onSwapConfirmed(item.meal_plan_item_id, selectedOption);
      onClose();
    } catch (err) {
      console.log('Error confirming swap:', err);
      Alert.alert('Swap Failed', 'Could not swap this meal right now. Please try again.');
    } finally {
      setIsSwapping(false);
    }
  }, [item, selectedOption, userId, onSwapConfirmed, onClose]);

  if (!visible || !item) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View
          style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom) }]}
          onStartShouldSetResponder={() => true}
        >
          <View style={styles.handleBar} />

          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Swap Meal</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                Alternatives for {item.name || item.food_name}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Feather name="x" size={24} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={Colors.clay} />
              <Text style={styles.loadingText}>Finding best alternative options...</Text>
            </View>
          ) : options.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No alternatives found for this meal.</Text>
            </View>
          ) : (
            <ScrollView style={styles.optionsList}>
              {options.map((opt: SwapOption, idx: number) => {
                const isSelected = selectedOption?.food_id === opt.food_id;
                return (
                  <TouchableOpacity
                    key={opt.food_id || idx}
                    style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                    onPress={() => setSelectedOption(opt)}
                    activeOpacity={0.8}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionName}>{opt.name || opt.food_name}</Text>
                      {opt.quantity_display && (
                        <Text style={styles.optionQty}>{opt.quantity_display}</Text>
                      )}
                      <Text style={styles.optionMacros}>
                        {opt.calories} kcal • P: {opt.protein}g • C: {opt.carbs}g • F: {opt.fat}g
                      </Text>
                      {opt.explanation && (
                        <Text style={styles.optionExplanation}>{opt.explanation}</Text>
                      )}
                    </View>

                    <View style={styles.radioCircle}>
                      {isSelected && <View style={styles.radioDot} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <View style={{ marginTop: Spacing.md }}>
            <PrimaryButton
              label={isSwapping ? 'Swapping…' : 'Confirm Swap'}
              onPress={handleConfirm}
              loading={isSwapping}
              disabled={!selectedOption || loading}
            />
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
    paddingTop: 12,
    maxHeight: '85%'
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
    alignItems: 'center',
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
    marginTop: 2
  },
  loadingContainer: {
    paddingVertical: 48,
    alignItems: 'center'
  },
  loadingText: {
    ...Typography.sansBody,
    color: Colors.textMuted,
    marginTop: 12
  },
  emptyContainer: {
    paddingVertical: 36,
    alignItems: 'center'
  },
  emptyText: {
    ...Typography.sansBody,
    color: Colors.textSecondary
  },
  optionsList: {
    maxHeight: 280
  },
  optionCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.md,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center'
  },
  optionCardSelected: {
    borderColor: Colors.primaryContainer,
    backgroundColor: Colors.clayTint
  },
  optionName: {
    ...Typography.serifDish,
    fontSize: 16,
    color: Colors.ink
  },
  optionQty: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 2
  },
  optionMacros: {
    ...Typography.sansMacro,
    color: Colors.clay,
    marginTop: 4
  },
  optionExplanation: {
    ...Typography.sansCaption,
    color: Colors.textSecondary,
    fontStyle: 'italic',
    marginTop: 4
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: Colors.primaryContainer,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.primaryContainer
  }
});
