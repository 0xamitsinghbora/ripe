import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  StyleSheet
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';
import { searchFoods, requestFood, logMeal, getRecipes } from '../services/api';
import { PrimaryButton } from './UI';
import { FoodItem, Recipe } from '../types';

export interface CustomLogModalProps {
  visible: boolean;
  mealType: string;
  mealLabel: string;
  selectedDay: string;
  getRealDateForWeekday: (day: string) => string;
  initialEditLog?: any;
  userId: string;
  onClose: () => void;
  onLogged: (mealSlot: string) => void;
  onCreateRecipe?: () => void;
  onRecipeMore?: (recipe: Recipe) => void;
  recipesRefreshKey?: any;
}

export const CustomLogModal = React.memo(function CustomLogModal({
  visible,
  mealType,
  mealLabel,
  selectedDay,
  getRealDateForWeekday,
  initialEditLog,
  userId,
  onClose,
  onLogged,
  onCreateRecipe,
  recipesRefreshKey
}: CustomLogModalProps) {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FoodItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'g' | 'serve' | 'piece'>('g');

  const [addedItems, setAddedItems] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [userRecipes, setUserRecipes] = useState<Recipe[]>([]);
  const [loadingRecipes, setLoadingRecipes] = useState(false);

  // Request food form state
  const [isRequesting, setIsRequesting] = useState(false);
  const [requestFoodName, setRequestFoodName] = useState('');
  const [requestFoodNote, setRequestFoodNote] = useState('');

  const searchDebounceTimer = useRef<any>(null);

  // Load recipes
  useEffect(() => {
    let isMounted = true;
    if (visible && userId) {
      setLoadingRecipes(true);
      getRecipes(userId)
        .then((res: any) => {
          if (isMounted) {
            setUserRecipes(Array.isArray(res) ? res : res?.recipes || []);
          }
        })
        .catch((err) => {
          console.log('[CustomLogModal] recipes fetch error:', err);
          if (isMounted) setUserRecipes([]);
        })
        .finally(() => {
          if (isMounted) setLoadingRecipes(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [visible, userId, recipesRefreshKey]);

  // Reset or initialize on visibility change
  useEffect(() => {
    if (visible) {
      setIsRequesting(false);
      setRequestFoodName('');
      setRequestFoodNote('');
      if (initialEditLog) {
        setSelectedFood({
          food_id: initialEditLog.food_id,
          name: initialEditLog.food_name || initialEditLog.name,
          serve_to_grams: initialEditLog.serve_to_grams,
          piece_to_grams: initialEditLog.piece_to_grams,
          calories: initialEditLog.calories_per_100g || initialEditLog.calories,
          protein: initialEditLog.protein_per_100g || initialEditLog.protein,
          carbs: initialEditLog.carbs_per_100g || initialEditLog.carbs,
          fat: initialEditLog.fat_per_100g || initialEditLog.fat
        });
        setQuantity(initialEditLog.quantity_value ? String(initialEditLog.quantity_value) : '');
        setUnit(initialEditLog.quantity_unit || 'g');
        setAddedItems([]);
        setSearchQuery('');
        setSearchResults([]);
      } else {
        setSearchQuery('');
        setSearchResults([]);
        setSelectedFood(null);
        setQuantity('');
        setUnit('g');
        setAddedItems([]);
      }
    }
  }, [visible, initialEditLog]);

  const handleSearchChange = useCallback((text: string) => {
    setSearchQuery(text);
    setIsRequesting(false);
    if (searchDebounceTimer.current) {
      clearTimeout(searchDebounceTimer.current);
    }
    if (text.trim().length > 0) {
      searchDebounceTimer.current = setTimeout(async () => {
        setIsSearching(true);
        try {
          const results = await searchFoods(text.trim());
          setSearchResults(Array.isArray(results) ? results : (results as any)?.foods || []);
        } catch (err) {
          console.log('Search error:', err);
        } finally {
          setIsSearching(false);
        }
      }, 350);
    } else {
      setSearchResults([]);
      setIsSearching(false);
    }
  }, []);

  const handleSelectFood = useCallback((food: FoodItem) => {
    setSelectedFood(food);
    setQuantity('');
    setUnit('g');
    setSearchResults([]);
  }, []);

  const handleAddItem = useCallback(() => {
    if (!selectedFood || !quantity || parseFloat(quantity) <= 0) return;

    const parsedQty = parseFloat(quantity);
    let gramEquivalent = parsedQty;

    if (unit === 'piece') {
      gramEquivalent = parsedQty * (selectedFood.piece_to_grams || 100);
    } else if (unit === 'serve') {
      gramEquivalent = parsedQty * (selectedFood.serve_to_grams || 100);
    }

    const ratio = gramEquivalent / 100;
    const newItem = {
      food_id: selectedFood.food_id || selectedFood.id,
      name: selectedFood.name || selectedFood.food_name,
      quantity_value: parsedQty,
      quantity_unit: unit,
      quantity_grams: Math.round(gramEquivalent),
      calories: Math.round((selectedFood.calories || 0) * ratio),
      protein: Math.round((selectedFood.protein || 0) * ratio),
      carbs: Math.round((selectedFood.carbs || 0) * ratio),
      fat: Math.round((selectedFood.fat || 0) * ratio)
    };

    setAddedItems((prev: any[]) => [...prev, newItem]);
    setSelectedFood(null);
    setQuantity('');
    setSearchQuery('');
  }, [selectedFood, quantity, unit]);

  const handleRemoveItem = useCallback((index: number) => {
    setAddedItems((prev: any[]) => prev.filter((_, i: number) => i !== index));
  }, []);

  const handleSaveLog = useCallback(async () => {
    if (addedItems.length === 0 && !selectedFood) return;

    let itemsToLog = [...addedItems];

    if (addedItems.length === 0 && selectedFood && quantity && parseFloat(quantity) > 0) {
      const parsedQty = parseFloat(quantity);
      let gramEquivalent = parsedQty;
      if (unit === 'piece') {
        gramEquivalent = parsedQty * (selectedFood.piece_to_grams || 100);
      } else if (unit === 'serve') {
        gramEquivalent = parsedQty * (selectedFood.serve_to_grams || 100);
      }
      const ratio = gramEquivalent / 100;
      itemsToLog.push({
        food_id: selectedFood.food_id || selectedFood.id,
        name: selectedFood.name || selectedFood.food_name,
        quantity_value: parsedQty,
        quantity_unit: unit,
        quantity_grams: Math.round(gramEquivalent),
        calories: Math.round((selectedFood.calories || 0) * ratio),
        protein: Math.round((selectedFood.protein || 0) * ratio),
        carbs: Math.round((selectedFood.carbs || 0) * ratio),
        fat: Math.round((selectedFood.fat || 0) * ratio)
      });
    }

    if (itemsToLog.length === 0) return;

    setIsSubmitting(true);
    try {
      const totals = itemsToLog.reduce(
        (acc, item) => ({
          calories: acc.calories + (item.calories || 0),
          protein: acc.protein + (item.protein || 0),
          carbs: acc.carbs + (item.carbs || 0),
          fat: acc.fat + (item.fat || 0)
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      );

      const payload = {
        meal_slot: mealType,
        date: getRealDateForWeekday(selectedDay),
        source: 'custom',
        items: itemsToLog,
        ...totals
      };

      await logMeal(userId, payload);
      onLogged(mealType);
      onClose();
    } catch (err: any) {
      console.log('Error logging meal:', err);
      Alert.alert('Error', 'Failed to save food log. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }, [addedItems, selectedFood, quantity, unit, mealType, selectedDay, getRealDateForWeekday, userId, onLogged, onClose]);

  const handleSubmitRequest = useCallback(async () => {
    if (!requestFoodName.trim()) return;

    setIsSubmitting(true);
    try {
      await requestFood(userId, requestFoodName.trim(), requestFoodNote.trim() || null);
      setIsRequesting(false);
      setRequestFoodName('');
      setRequestFoodNote('');
      Alert.alert('Request Sent', "Thanks, we'll review and add this food soon!");
    } catch (err) {
      console.log('Error submitting food request:', err);
      Alert.alert('Error', 'Failed to submit food request.');
    } finally {
      setIsSubmitting(false);
    }
  }, [requestFoodName, requestFoodNote, userId]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom) }]}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Log {mealLabel || 'Food'}</Text>
              <Text style={styles.subtitle}>Search or create custom entries</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Feather name="x" size={24} color={Colors.ink} />
            </TouchableOpacity>
          </View>

          {/* Search Bar */}
          <View style={styles.searchBar}>
            <Feather name="search" size={18} color={Colors.textMuted} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search foods..."
              placeholderTextColor={Colors.outline}
              value={searchQuery}
              onChangeText={handleSearchChange}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity onPress={() => handleSearchChange('')}>
                <Feather name="x-circle" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          {isSearching && (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="small" color={Colors.clay} />
            </View>
          )}

          {/* Search Results */}
          {searchResults.length > 0 && !selectedFood && (
            <ScrollView style={styles.resultsList} keyboardShouldPersistTaps="handled">
              {searchResults.map((item: FoodItem, idx: number) => (
                <TouchableOpacity
                  key={item.food_id || item.id || idx}
                  style={styles.resultItem}
                  onPress={() => handleSelectFood(item)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultName}>{item.name || item.food_name}</Text>
                    <Text style={styles.resultDetails}>
                      {Math.round(item.calories || 0)} kcal • P: {Math.round(item.protein || 0)}g • C: {Math.round(item.carbs || 0)}g • F: {Math.round(item.fat || 0)}g
                    </Text>
                  </View>
                  <Feather name="plus-circle" size={20} color={Colors.clay} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {/* Selected Food Quantity Configurator */}
          {selectedFood && (
            <View style={styles.selectedFoodCard}>
              <View style={styles.selectedFoodHeader}>
                <Text style={styles.selectedFoodName}>{selectedFood.name || selectedFood.food_name}</Text>
                <TouchableOpacity onPress={() => setSelectedFood(null)}>
                  <Feather name="x" size={18} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>

              <View style={styles.quantityRow}>
                <TextInput
                  style={styles.quantityInput}
                  placeholder="Amount"
                  placeholderTextColor={Colors.outline}
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="numeric"
                  returnKeyType="done"
                />

                <View style={styles.unitPills}>
                  {(['g', 'serve', 'piece'] as const).map((u) => (
                    <TouchableOpacity
                      key={u}
                      style={[styles.unitPill, unit === u && styles.unitPillActive]}
                      onPress={() => setUnit(u)}
                    >
                      <Text style={[styles.unitPillText, unit === u && styles.unitPillTextActive]}>
                        {u === 'g' ? 'grams' : u}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity style={styles.addBtn} onPress={handleAddItem}>
                  <Text style={styles.addBtnText}>+ Add</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Added items list */}
          {addedItems.length > 0 && (
            <View style={styles.addedSection}>
              <Text style={styles.addedSectionTitle}>Added to this meal:</Text>
              {addedItems.map((item: any, idx: number) => (
                <View key={idx} style={styles.addedItemRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.addedItemName}>
                      {item.name} ({item.quantity_value} {item.quantity_unit})
                    </Text>
                    <Text style={styles.addedItemMacros}>
                      {item.calories} kcal • P: {item.protein}g • C: {item.carbs}g • F: {item.fat}g
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleRemoveItem(idx)} style={styles.removeBtn}>
                    <Feather name="trash-2" size={16} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {/* User Recipes shortcut */}
          {!searchQuery && !selectedFood && userRecipes.length > 0 && (
            <View style={styles.recipesSection}>
              <Text style={styles.sectionTitle}>Your Recipes</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {userRecipes.map((r: Recipe) => (
                  <TouchableOpacity
                    key={r.id || r.name}
                    style={styles.recipeChip}
                    onPress={() => {
                      setAddedItems((prev: any[]) => [
                        ...prev,
                        {
                          recipe_name: r.name,
                          calories: r.calories || 0,
                          protein: r.protein || 0,
                          carbs: r.carbs || 0,
                          fat: r.fat || 0,
                          quantity_value: 1,
                          quantity_unit: 'serving'
                        }
                      ]);
                    }}
                  >
                    <Text style={styles.recipeChipName}>{r.name}</Text>
                    <Text style={styles.recipeChipKcal}>{r.calories} kcal</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Food Request Drawer toggle */}
          {!selectedFood && (
            <View style={styles.requestDrawer}>
              {!isRequesting ? (
                <TouchableOpacity
                  style={styles.requestToggleBtn}
                  onPress={() => setIsRequesting(true)}
                >
                  <Text style={styles.requestToggleText}>Can't find your food? Request it here</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.requestForm}>
                  <Text style={styles.requestFormTitle}>Request a Food Item</Text>
                  <TextInput
                    style={styles.requestInput}
                    placeholder="Food name (e.g. Masala Oats)"
                    placeholderTextColor={Colors.outline}
                    value={requestFoodName}
                    onChangeText={setRequestFoodName}
                  />
                  <TextInput
                    style={styles.requestInput}
                    placeholder="Brand or details (optional)"
                    placeholderTextColor={Colors.outline}
                    value={requestFoodNote}
                    onChangeText={setRequestFoodNote}
                  />
                  <View style={styles.requestFormActions}>
                    <TouchableOpacity
                      style={styles.requestCancelBtn}
                      onPress={() => setIsRequesting(false)}
                    >
                      <Text style={styles.requestCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.requestSubmitBtn}
                      onPress={handleSubmitRequest}
                      disabled={isSubmitting}
                    >
                      <Text style={styles.requestSubmitText}>Submit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Submit Log Button */}
          {(addedItems.length > 0 || (selectedFood && quantity)) && (
            <View style={styles.submitSection}>
              <PrimaryButton
                label="Save Food Log"
                onPress={handleSaveLog}
                loading={isSubmitting}
              />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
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
    paddingTop: Spacing.lg,
    maxHeight: '90%'
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md
  },
  title: {
    ...Typography.serifSection,
    color: Colors.ink
  },
  subtitle: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 2
  },
  closeBtn: {
    padding: 4
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.input,
    borderWidth: 0.5,
    borderColor: Colors.outlineVariant,
    paddingHorizontal: 12,
    height: 46,
    marginBottom: Spacing.sm
  },
  searchIcon: {
    marginRight: 8
  },
  searchInput: {
    flex: 1,
    ...Typography.sansBody,
    color: Colors.onSurface
  },
  centerContainer: {
    paddingVertical: 16,
    alignItems: 'center'
  },
  resultsList: {
    maxHeight: 180,
    marginBottom: Spacing.sm
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.outlineVariant
  },
  resultName: {
    ...Typography.serifDish,
    fontSize: 15,
    color: Colors.onSurface
  },
  resultDetails: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 2
  },
  selectedFoodCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.clayTint,
    marginBottom: Spacing.sm
  },
  selectedFoodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  selectedFoodName: {
    ...Typography.serifDish,
    color: Colors.ink
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  quantityInput: {
    width: 70,
    height: 38,
    borderRadius: Radius.input,
    borderWidth: 1,
    borderColor: Colors.outlineVariant,
    backgroundColor: Colors.background,
    textAlign: 'center',
    ...Typography.sansBody,
    color: Colors.onSurface
  },
  unitPills: {
    flexDirection: 'row',
    gap: 4
  },
  unitPill: {
    paddingHorizontal: 8,
    height: 38,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceLow,
    justifyContent: 'center',
    alignItems: 'center'
  },
  unitPillActive: {
    backgroundColor: Colors.primaryContainer
  },
  unitPillText: {
    ...Typography.sansCaption,
    color: Colors.onSurfaceVariant
  },
  unitPillTextActive: {
    color: Colors.white
  },
  addBtn: {
    marginLeft: 'auto',
    backgroundColor: Colors.clay,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: Radius.pill,
    justifyContent: 'center',
    alignItems: 'center'
  },
  addBtnText: {
    ...Typography.sansButton,
    color: Colors.white
  },
  addedSection: {
    marginBottom: Spacing.sm
  },
  addedSectionTitle: {
    ...Typography.labelSm,
    color: Colors.textMuted,
    marginBottom: 6
  },
  addedItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    padding: 8,
    borderRadius: Radius.md,
    marginBottom: 4
  },
  addedItemName: {
    ...Typography.serifDish,
    fontSize: 14,
    color: Colors.ink
  },
  addedItemMacros: {
    ...Typography.sansCaption,
    color: Colors.textMuted
  },
  removeBtn: {
    padding: 6
  },
  recipesSection: {
    marginVertical: Spacing.sm
  },
  sectionTitle: {
    ...Typography.labelSm,
    color: Colors.textMuted,
    marginBottom: 6
  },
  recipeChip: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.card,
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginRight: 8
  },
  recipeChipName: {
    ...Typography.serifDish,
    fontSize: 13,
    color: Colors.ink
  },
  recipeChipKcal: {
    ...Typography.sansCaption,
    color: Colors.clay,
    marginTop: 2
  },
  requestDrawer: {
    marginVertical: Spacing.sm
  },
  requestToggleBtn: {
    paddingVertical: 8,
    alignItems: 'center'
  },
  requestToggleText: {
    ...Typography.sansCaption,
    color: Colors.clay,
    textDecorationLine: 'underline'
  },
  requestForm: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: 12,
    borderWidth: 0.5,
    borderColor: Colors.border
  },
  requestFormTitle: {
    ...Typography.serifDish,
    fontSize: 14,
    color: Colors.ink,
    marginBottom: 8
  },
  requestInput: {
    height: 38,
    borderRadius: Radius.input,
    borderWidth: 0.5,
    borderColor: Colors.outlineVariant,
    paddingHorizontal: 10,
    backgroundColor: Colors.background,
    ...Typography.sansBody,
    fontSize: 13,
    marginBottom: 8
  },
  requestFormActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8
  },
  requestCancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  requestCancelText: {
    ...Typography.sansCaption,
    color: Colors.textMuted
  },
  requestSubmitBtn: {
    backgroundColor: Colors.clay,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.pill
  },
  requestSubmitText: {
    ...Typography.sansButton,
    color: Colors.white
  },
  submitSection: {
    marginTop: Spacing.sm
  }
});
