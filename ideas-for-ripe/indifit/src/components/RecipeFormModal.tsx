import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import { searchFoods, createRecipe, updateRecipe } from '../services/api';
import { PrimaryButton } from './UI';
import { Recipe, RecipeIngredient, FoodItem } from '../types';

export interface RecipeFormModalProps {
  visible: boolean;
  userId: string;
  editRecipe?: Recipe | null;
  onClose: () => void;
  onSaved: () => void;
}

export const RecipeFormModal = React.memo(function RecipeFormModal({
  visible,
  userId,
  editRecipe,
  onClose,
  onSaved
}: RecipeFormModalProps) {
  const insets = useSafeAreaInsets();
  const [recipeName, setRecipeName] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);

  // Search ingredient state
  const [ingredientQuery, setIngredientQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FoodItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'g' | 'serve' | 'piece'>('g');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const searchTimer = useRef<any>(null);

  useEffect(() => {
    if (visible) {
      if (editRecipe) {
        setRecipeName(editRecipe.name || '');
        setIngredients(editRecipe.ingredients || []);
      } else {
        setRecipeName('');
        setIngredients([]);
      }
      setIngredientQuery('');
      setSearchResults([]);
      setSelectedFood(null);
      setQuantity('');
      setUnit('g');
    }
  }, [visible, editRecipe]);

  const handleSearchChange = useCallback((text: string) => {
    setIngredientQuery(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);

    if (text.trim().length > 0) {
      searchTimer.current = setTimeout(async () => {
        setIsSearching(true);
        try {
          const results = await searchFoods(text.trim());
          setSearchResults(Array.isArray(results) ? results : (results as any)?.foods || []);
        } catch (err) {
          console.log('Error searching ingredients:', err);
        } finally {
          setIsSearching(false);
        }
      }, 350);
    } else {
      setSearchResults([]);
      setIsSearching(false);
    }
  }, []);

  const handleAddIngredient = useCallback(() => {
    if (!selectedFood || !quantity || parseFloat(quantity) <= 0) return;

    const parsedQty = parseFloat(quantity);
    let grams = parsedQty;
    if (unit === 'piece') grams = parsedQty * (selectedFood.piece_to_grams || 100);
    else if (unit === 'serve') grams = parsedQty * (selectedFood.serve_to_grams || 100);

    const ratio = grams / 100;
    const newIngredient: RecipeIngredient = {
      food_id: selectedFood.food_id || selectedFood.id,
      name: selectedFood.name || selectedFood.food_name || 'Ingredient',
      quantity_display: `${parsedQty} ${unit}`,
      quantity_unit: unit,
      quantity_grams: Math.round(grams),
      calories: Math.round((selectedFood.calories || 0) * ratio),
      protein: Math.round((selectedFood.protein || 0) * ratio),
      carbs: Math.round((selectedFood.carbs || 0) * ratio),
      fat: Math.round((selectedFood.fat || 0) * ratio)
    };

    setIngredients((prev: RecipeIngredient[]) => [...prev, newIngredient]);
    setSelectedFood(null);
    setQuantity('');
    setIngredientQuery('');
    setSearchResults([]);
  }, [selectedFood, quantity, unit]);

  const handleRemoveIngredient = useCallback((index: number) => {
    setIngredients((prev: RecipeIngredient[]) => prev.filter((_, i: number) => i !== index));
  }, []);

  const totalMacros = ingredients.reduce(
    (acc: { calories: number; protein: number; carbs: number; fat: number }, ing: RecipeIngredient) => ({
      calories: acc.calories + (ing.calories || 0),
      protein: acc.protein + (ing.protein || 0),
      carbs: acc.carbs + (ing.carbs || 0),
      fat: acc.fat + (ing.fat || 0)
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const handleSaveRecipe = useCallback(async () => {
    if (!recipeName.trim()) {
      Alert.alert('Missing Name', 'Please enter a name for the recipe.');
      return;
    }
    if (ingredients.length === 0) {
      Alert.alert('Missing Ingredients', 'Please add at least one ingredient.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editRecipe && editRecipe.id) {
        await updateRecipe(editRecipe.id, userId, {
          name: recipeName.trim(),
          ingredients,
          ...totalMacros
        });
      } else {
        await createRecipe(userId, recipeName.trim(), ingredients);
      }
      onSaved();
      onClose();
    } catch (err) {
      console.log('Error saving recipe:', err);
      Alert.alert('Error', 'Failed to save recipe. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }, [recipeName, ingredients, editRecipe, userId, totalMacros, onSaved, onClose]);

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom) }]}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>{editRecipe ? 'Edit Recipe' : 'New Recipe'}</Text>
              <Text style={styles.subtitle}>Combine foods into a single quick-log recipe</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Feather name="x" size={24} color={Colors.ink} />
            </TouchableOpacity>
          </View>

          {/* Recipe Name Input */}
          <TextInput
            style={styles.recipeNameInput}
            placeholder="Recipe name (e.g. Morning Protein Shake)"
            placeholderTextColor={Colors.outline}
            value={recipeName}
            onChangeText={setRecipeName}
            returnKeyType="done"
          />

          {/* Ingredient Search */}
          <View style={styles.searchBar}>
            <Feather name="search" size={18} color={Colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Add an ingredient..."
              placeholderTextColor={Colors.outline}
              value={ingredientQuery}
              onChangeText={handleSearchChange}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {ingredientQuery.length > 0 && (
              <TouchableOpacity onPress={() => handleSearchChange('')}>
                <Feather name="x-circle" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {isSearching && (
            <View style={{ paddingVertical: 12, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={Colors.clay} />
            </View>
          )}

          {/* Search results list */}
          {searchResults.length > 0 && !selectedFood && (
            <ScrollView style={styles.resultsList} keyboardShouldPersistTaps="handled">
              {searchResults.map((item: FoodItem, idx: number) => (
                <TouchableOpacity
                  key={item.food_id || item.id || idx}
                  style={styles.resultItem}
                  onPress={() => {
                    setSelectedFood(item);
                    setSearchResults([]);
                    setIngredientQuery(item.name || item.food_name || '');
                  }}
                >
                  <Text style={styles.resultName}>{item.name || item.food_name}</Text>
                  <Feather name="plus-circle" size={18} color={Colors.clay} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {/* Selected Food Quantity */}
          {selectedFood && (
            <View style={styles.selectedRow}>
              <TextInput
                style={styles.quantityInput}
                placeholder="Amount"
                placeholderTextColor={Colors.outline}
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="numeric"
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

              <TouchableOpacity style={styles.addBtn} onPress={handleAddIngredient}>
                <Text style={styles.addBtnText}>+ Add</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Added Ingredients */}
          {ingredients.length > 0 && (
            <ScrollView style={styles.ingredientsScroll}>
              <Text style={styles.sectionTitle}>Ingredients:</Text>
              {ingredients.map((ing: RecipeIngredient, idx: number) => (
                <View key={idx} style={styles.ingredientRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ingredientName}>{ing.name}</Text>
                    <Text style={styles.ingredientSub}>
                      {ing.quantity_display} • {ing.calories} kcal • P: {ing.protein}g
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleRemoveIngredient(idx)}>
                    <Feather name="trash-2" size={16} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              ))}

              <View style={styles.totalsCard}>
                <Text style={styles.totalsTitle}>Total Recipe Nutrition:</Text>
                <Text style={styles.totalsMacros}>
                  {totalMacros.calories} kcal • P: {totalMacros.protein}g • C: {totalMacros.carbs}g • F: {totalMacros.fat}g
                </Text>
              </View>
            </ScrollView>
          )}

          {/* Submit */}
          <View style={{ marginTop: Spacing.md }}>
            <PrimaryButton
              label={editRecipe ? 'Update Recipe' : 'Save Recipe'}
              onPress={handleSaveRecipe}
              loading={isSubmitting}
              disabled={!recipeName.trim() || ingredients.length === 0}
            />
          </View>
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
  recipeNameInput: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.input,
    borderWidth: 0.5,
    borderColor: Colors.outlineVariant,
    paddingHorizontal: 14,
    height: 46,
    ...Typography.serifDish,
    color: Colors.onSurface,
    marginBottom: Spacing.sm
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.input,
    borderWidth: 0.5,
    borderColor: Colors.outlineVariant,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: Spacing.sm
  },
  searchInput: {
    flex: 1,
    ...Typography.sansBody,
    color: Colors.onSurface
  },
  resultsList: {
    maxHeight: 140,
    marginBottom: Spacing.sm
  },
  resultItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.outlineVariant
  },
  resultName: {
    ...Typography.sansBody,
    color: Colors.ink
  },
  selectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.sm
  },
  quantityInput: {
    width: 65,
    height: 38,
    borderRadius: Radius.input,
    borderWidth: 1,
    borderColor: Colors.outlineVariant,
    backgroundColor: Colors.surface,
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
  ingredientsScroll: {
    maxHeight: 160
  },
  sectionTitle: {
    ...Typography.labelSm,
    color: Colors.textMuted,
    marginBottom: 6
  },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    padding: 8,
    borderRadius: Radius.md,
    marginBottom: 4
  },
  ingredientName: {
    ...Typography.serifDish,
    fontSize: 14,
    color: Colors.ink
  },
  ingredientSub: {
    ...Typography.sansCaption,
    color: Colors.textMuted
  },
  totalsCard: {
    backgroundColor: Colors.surfaceLow,
    padding: 10,
    borderRadius: Radius.card,
    marginTop: 8
  },
  totalsTitle: {
    ...Typography.labelSm,
    color: Colors.clayOnTint
  },
  totalsMacros: {
    ...Typography.sansMacro,
    color: Colors.ink,
    marginTop: 2
  }
});
