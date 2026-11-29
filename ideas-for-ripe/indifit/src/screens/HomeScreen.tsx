import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { Feather } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';
import {
  DayChip,
  MacroRow,
  MacroBar,
  SectionHeader,
  LogPills,
  PrimaryButton
} from '../components/UI';
import { CustomLogModal } from '../components/CustomLogModal';
import { SwapModal } from '../components/SwapModal';
import { RecipeFormModal } from '../components/RecipeFormModal';
import { RecipeDetailsModal } from '../components/RecipeDetailsModal';
import { FoodLogActionSheet } from '../components/FoodLogActionSheet';
import { FoodDetailsModal } from '../components/FoodDetailsModal';
import {
  getFoodLogs,
  logMeal,
  deleteFoodLog,
  getProfile,
  deleteRecipe
} from '../services/api';
import {
  MealPlan,
  MealPlanItem,
  FoodLog,
  FoodItem,
  Recipe,
  SwapOption,
  UserProfile,
  LogTotals
} from '../types';

export interface HomeScreenProps {
  mealPlan: MealPlan;
  userId: string;
  onRefresh: () => void;
  onReset: () => void;
}

type TabType = 'plan' | 'progress' | 'shopping' | 'profile';

const DAYS_OF_WEEK = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday'
] as const;

function getCurrentWeekday(): string {
  const dayIndex = new Date().getDay(); // 0 is Sunday
  return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][dayIndex];
}

function getRealDateForWeekday(weekday: string): string {
  const now = new Date();
  const currentDayIndex = now.getDay();
  const targetDayMap: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6
  };

  const targetIndex = targetDayMap[weekday.toLowerCase()] ?? 1;
  const currentMondayOffset = currentDayIndex === 0 ? -6 : 1 - currentDayIndex;

  const targetDate = new Date(now);
  targetDate.setDate(now.getDate() + currentMondayOffset + (targetIndex === 0 ? 6 : targetIndex - 1));

  const yyyy = targetDate.getFullYear();
  const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
  const dd = String(targetDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatQuantity(food: FoodItem): string {
  if (food.quantity_display) {
    const lower = food.quantity_display.toLowerCase();
    if (lower.includes('serve')) {
      return `${food.quantity_grams || 0}g`;
    }
  }
  if (food.quantity_unit === 'piece') {
    return `${food.quantity_grams || 0}g`;
  }
  if (food.quantity_display && food.quantity_unit) {
    return `${food.quantity_display} ${food.quantity_unit}`;
  }
  if (food.quantity_value && food.quantity_unit) {
    return `${food.quantity_value} ${food.quantity_unit}`;
  }
  return `${food.quantity_grams || 100}g`;
}

export default function HomeScreen({
  mealPlan: initialPlan,
  userId,
  onRefresh,
  onReset
}: HomeScreenProps) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TabType>('plan');
  const [selectedDay, setSelectedDay] = useState<string>(getCurrentWeekday());
  const [planState, setPlanState] = useState<MealPlan>(initialPlan);

  // Profile data
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Food logs state
  const [dayLogs, setDayLogs] = useState<FoodLog[]>([]);
  const [dayTotals, setDayTotals] = useState<LogTotals>({
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0
  });
  const [itemStatuses, setItemStatuses] = useState<Record<string, 'followed' | 'skipped' | 'not_followed'>>({});
  const [customLogsBySlot, setCustomLogsBySlot] = useState<Record<string, FoodLog[]>>({});

  // Modals state
  const [swapModalState, setSwapModalState] = useState<{
    visible: boolean;
    item: MealPlanItem | null;
  }>({ visible: false, item: null });

  const [customLogModalState, setCustomLogModalState] = useState<{
    visible: boolean;
    mealType: string;
    mealLabel: string;
    day: string;
    initialEditLog: any | null;
  }>({
    visible: false,
    mealType: '',
    mealLabel: '',
    day: selectedDay,
    initialEditLog: null
  });

  const [recipeFormState, setRecipeFormState] = useState<{
    visible: boolean;
    editRecipe: Recipe | null;
  }>({ visible: false, editRecipe: null });

  const [recipeDetailsState, setRecipeDetailsState] = useState<{
    visible: boolean;
    recipe: Recipe | null;
  }>({ visible: false, recipe: null });

  const [logActionSheetState, setLogActionSheetState] = useState<{
    visible: boolean;
    log: FoodLog | null;
    mode: 'main' | 'custom';
  }>({ visible: false, log: null, mode: 'main' });

  const [foodDetailsState, setFoodDetailsState] = useState<{
    visible: boolean;
    food: FoodItem | null;
  }>({ visible: false, food: null });

  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'failed'>('idle');

  // Load profile
  const fetchProfile = useCallback(async () => {
    if (!userId) return;
    setLoadingProfile(true);
    try {
      const data = await getProfile(userId);
      setProfile(data);
    } catch (err) {
      console.log('Error loading profile:', err);
    } finally {
      setLoadingProfile(false);
    }
  }, [userId]);

  // Load food logs for selected day
  const fetchDayLogs = useCallback(async () => {
    if (!userId) return;
    try {
      const dateStr = getRealDateForWeekday(selectedDay);
      const res = await getFoodLogs(userId, dateStr);

      if (res) {
        if (res.totals) setDayTotals(res.totals);

        const logs = res.logs || [];
        setDayLogs(logs);

        const statuses: Record<string, any> = {};
        const customSlots: Record<string, FoodLog[]> = {};

        logs.forEach((log) => {
          if (log.meal_plan_item_id && log.status) {
            statuses[log.meal_plan_item_id] = log.status;
          }
          if (log.source !== 'plan' && log.meal_slot) {
            if (!customSlots[log.meal_slot]) customSlots[log.meal_slot] = [];
            customSlots[log.meal_slot].push(log);
          }
        });

        setItemStatuses(statuses);
        setCustomLogsBySlot(customSlots);
      }
    } catch (err) {
      console.log('Error fetching day logs:', err);
    }
  }, [userId, selectedDay]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    fetchDayLogs();
  }, [fetchDayLogs]);

  // Handle Log Status Toggle on Meal Item (Followed / Skipped)
  const handleToggleMealStatus = async (item: MealPlanItem, choice: 'followed' | 'skipped') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const itemId = item.meal_plan_item_id || item.id;
    if (!itemId) return;

    const newStatus = itemStatuses[itemId] === choice ? 'not_followed' : choice;

    setItemStatuses((prev: Record<string, 'followed' | 'skipped' | 'not_followed'>) => ({ ...prev, [itemId]: newStatus }));

    try {
      const dateStr = getRealDateForWeekday(selectedDay);
      await logMeal(userId, {
        meal_plan_item_id: itemId,
        food_id: item.food_id || item.id,
        food_name: item.name || item.food_name,
        calories: item.calories || 0,
        protein: item.protein || 0,
        carbs: item.carbs || 0,
        fat: item.fat || 0,
        status: newStatus,
        source: 'plan',
        date: dateStr,
        meal_slot: item.meal_slot || item.meal_type
      });
      fetchDayLogs();
    } catch (err) {
      console.log('Error logging meal status:', err);
    }
  };

  // Handle Swap Meal Confirmed
  const handleSwapConfirmed = (mealPlanItemId: string, replacement: SwapOption) => {
    setPlanState((prevPlan: any) => {
      if (!prevPlan?.days) return prevPlan;
      const updatedDays = { ...prevPlan.days };
      const currentDayPlan = updatedDays[selectedDay];
      if (!currentDayPlan) return prevPlan;

      const updatedDayPlan = { ...currentDayPlan };
      Object.keys(updatedDayPlan).forEach((slot) => {
        if (Array.isArray(updatedDayPlan[slot])) {
          updatedDayPlan[slot] = updatedDayPlan[slot].map((mItem: MealPlanItem) => {
            if (mItem.meal_plan_item_id === mealPlanItemId) {
              return {
                ...mItem,
                name: replacement.name || replacement.food_name,
                food_id: replacement.food_id,
                calories: replacement.calories,
                protein: replacement.protein,
                carbs: replacement.carbs,
                fat: replacement.fat,
                quantity_display: replacement.quantity_display,
                quantity_grams: replacement.quantity_grams,
                quantity_unit: replacement.quantity_unit
              };
            }
            return mItem;
          });
        }
      });

      updatedDays[selectedDay] = updatedDayPlan;
      return { ...prevPlan, days: updatedDays };
    });
  };

  // Copy Tester ID
  const handleCopyTesterId = async () => {
    if (!userId) return;
    try {
      await Clipboard.setStringAsync(userId);
      setCopyFeedback('copied');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTimeout(() => setCopyFeedback('idle'), 2500);
    } catch (err) {
      setCopyFeedback('failed');
      setTimeout(() => setCopyFeedback('idle'), 2500);
    }
  };

  // Calculate day plan meals and target totals
  const currentDayPlan = planState?.days?.[selectedDay] || {};

  const targets = useMemo(() => {
    return (
      planState?.targets || {
        calories: 2000,
        protein: 140,
        carbs: 220,
        fat: 60
      }
    );
  }, [planState]);

  // Tab switch handler
  const handleTabPress = (tab: TabType) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveTab(tab);
  };

  // Day eyebrow title
  const eyebrowDate = useMemo(() => {
    const today = getCurrentWeekday();
    if (selectedDay.toLowerCase() === today) return 'TODAY';
    return selectedDay.toUpperCase();
  }, [selectedDay]);

  // Render Plan Screen
  const renderPlanScreen = () => {
    const mealSlots = ['breakfast', 'lunch', 'snack', 'dinner'];
    const slotEmojis: Record<string, string> = {
      breakfast: '☀️',
      lunch: '🥗',
      snack: '🍎',
      dinner: '🍲'
    };
    const slotTitles: Record<string, string> = {
      breakfast: 'Breakfast',
      lunch: 'Lunch',
      snack: 'Snacks',
      dinner: 'Dinner'
    };

    return (
      <View style={styles.tabContent}>
        {/* Day Selector Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.dayChipsScroll}
          contentContainerStyle={styles.dayChipsContent}
        >
          {DAYS_OF_WEEK.map((d) => (
            <DayChip
              key={d}
              label={d.slice(0, 3).toUpperCase()}
              active={selectedDay === d}
              onPress={() => setSelectedDay(d)}
            />
          ))}
        </ScrollView>

        {/* Daily Macros Targets Summary Card */}
        <View style={styles.macroSummaryCard}>
          <View style={styles.eyebrowRow}>
            <Text style={styles.eyebrow}>{eyebrowDate}'S TARGETS</Text>
            <TouchableOpacity onPress={onRefresh} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Feather name="refresh-cw" size={16} color={Colors.clay} />
            </TouchableOpacity>
          </View>

          <MacroRow
            kcal={targets.calories || 2000}
            protein={targets.protein || 140}
            carbs={targets.carbs || 220}
            fat={targets.fat || 60}
          />

          <View style={{ marginTop: 14 }}>
            <MacroBar
              label="Calories Consumed"
              value={dayTotals.calories}
              max={targets.calories || 2000}
              color={Colors.turmeric}
            />
            <MacroBar
              label="Protein"
              value={dayTotals.protein}
              max={targets.protein || 140}
              color={Colors.curryLeaf}
            />
          </View>
        </View>

        {/* Meal Sections */}
        {mealSlots.map((slotKey) => {
          const slotItems: MealPlanItem[] = currentDayPlan[slotKey] || [];
          const customItems: FoodLog[] = customLogsBySlot[slotKey] || [];

          return (
            <View key={slotKey} style={styles.mealSectionCard}>
              <SectionHeader
                emoji={slotEmojis[slotKey] || '🍽️'}
                title={slotTitles[slotKey] || slotKey}
              />

              <View style={styles.mealItemsContainer}>
                {slotItems.map((item, idx) => {
                  const itemId = item.meal_plan_item_id || item.id || String(idx);
                  const status = itemStatuses[itemId] || 'not_followed';

                  return (
                    <View key={itemId} style={styles.mealItemRow}>
                      <View style={{ flex: 1 }}>
                        <TouchableOpacity
                          onPress={() => setFoodDetailsState({ visible: true, food: item })}
                        >
                          <Text style={styles.mealItemName}>{item.name || item.food_name}</Text>
                          <Text style={styles.mealItemQty}>{formatQuantity(item)}</Text>
                          <Text style={styles.mealItemMacros}>
                            {Math.round(item.calories || 0)} kcal • P: {Math.round(item.protein || 0)}g • C: {Math.round(item.carbs || 0)}g • F: {Math.round(item.fat || 0)}g
                          </Text>
                        </TouchableOpacity>

                        <View style={styles.mealItemActions}>
                          <TouchableOpacity
                            style={styles.swapBtn}
                            onPress={() => setSwapModalState({ visible: true, item })}
                          >
                            <Feather name="refresh-cw" size={13} color={Colors.clay} style={{ marginRight: 4 }} />
                            <Text style={styles.swapBtnText}>Swap</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* Log followed/skipped pills */}
                      <View style={styles.logPillsWrapper}>
                        <LogPills
                          status={status}
                          onSelect={(choice) => handleToggleMealStatus(item, choice)}
                        />
                      </View>
                    </View>
                  );
                })}

                {/* Custom Logged Items in this slot */}
                {customItems.map((cLog, cIdx) => (
                  <TouchableOpacity
                    key={cLog.id || cIdx}
                    style={styles.customLogRow}
                    onPress={() => setLogActionSheetState({ visible: true, log: cLog, mode: 'custom' })}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.customBadgeRow}>
                        <Text style={styles.customBadge}>CUSTOM</Text>
                        <Text style={styles.mealItemName}>{cLog.name || cLog.food_name}</Text>
                      </View>
                      <Text style={styles.mealItemMacros}>
                        {Math.round(cLog.calories || 0)} kcal • P: {Math.round(cLog.protein || 0)}g
                      </Text>
                    </View>
                    <Feather name="more-vertical" size={18} color={Colors.textMuted} />
                  </TouchableOpacity>
                ))}

                {/* + Log Extra Food button for this slot */}
                <TouchableOpacity
                  style={styles.addSlotLogBtn}
                  onPress={() =>
                    setCustomLogModalState({
                      visible: true,
                      mealType: slotKey,
                      mealLabel: slotTitles[slotKey] || slotKey,
                      day: selectedDay,
                      initialEditLog: null
                    })
                  }
                >
                  <Feather name="plus" size={16} color={Colors.clay} style={{ marginRight: 4 }} />
                  <Text style={styles.addSlotLogText}>Log Food / Extra</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  // Render Progress Screen
  const renderProgressScreen = () => {
    const totalWeeklyMeals = 28;
    const completedMeals = dayLogs.filter((l: FoodLog) => l.status === 'followed').length;
    const adherencePct = Math.round((completedMeals / totalWeeklyMeals) * 100) || 0;

    let adherenceMessage = "Great consistency! Keep it up";
    if (adherencePct < 50) {
      adherenceMessage = "Let's get back on track — small steps count";
    } else if (adherencePct < 70) {
      adherenceMessage = "Good effort — aim for one more meal tomorrow";
    }

    return (
      <View style={styles.tabContent}>
        {/* Header */}
        <Text style={styles.screenHeaderTitle}>Progress & Tracker</Text>

        {/* Adherence Card */}
        <View style={styles.adherenceCard}>
          <Text style={styles.adherenceTitle}>Weekly Consistency</Text>
          <Text style={styles.adherencePct}>{adherencePct}%</Text>
          <Text style={styles.adherenceMsg}>{adherenceMessage}</Text>

          {/* 7-Day Consistency Row */}
          <View style={styles.daysLetterRow}>
            {DAYS_OF_WEEK.map((d) => (
              <View key={d} style={styles.dayLetterCol}>
                <View
                  style={[
                    styles.dayAdherenceDot,
                    selectedDay === d && styles.dayAdherenceDotActive
                  ]}
                />
                <Text style={styles.dayLetterText}>{d.charAt(0).toUpperCase()}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Day's Consumed vs Target Breakdown */}
        <View style={styles.card}>
          <Text style={styles.cardHeaderTitle}>Today's Consumed vs Target</Text>
          <MacroBar
            label="Calories"
            value={dayTotals.calories}
            max={targets.calories || 2000}
            color={Colors.turmeric}
          />
          <MacroBar
            label="Protein"
            value={dayTotals.protein}
            max={targets.protein || 140}
            color={Colors.curryLeaf}
          />
          <MacroBar
            label="Carbs"
            value={dayTotals.carbs}
            max={targets.carbs || 220}
            color={Colors.gold}
          />
          <MacroBar
            label="Fat"
            value={dayTotals.fat}
            max={targets.fat || 60}
            color={Colors.clay}
          />
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActionsRow}>
          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() =>
              setCustomLogModalState({
                visible: true,
                mealType: 'snack',
                mealLabel: 'Snack',
                day: selectedDay,
                initialEditLog: null
              })
            }
          >
            <Feather name="plus-circle" size={18} color={Colors.white} style={{ marginRight: 6 }} />
            <Text style={styles.quickActionText}>Quick Log</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickActionBtn, { backgroundColor: Colors.curryLeaf }]}
            onPress={() => setRecipeFormState({ visible: true, editRecipe: null })}
          >
            <Feather name="book-open" size={18} color={Colors.white} style={{ marginRight: 6 }} />
            <Text style={styles.quickActionText}>New Recipe</Text>
          </TouchableOpacity>
        </View>

        {/* Logged Foods List */}
        <View style={styles.card}>
          <Text style={styles.cardHeaderTitle}>Logged Foods Today ({dayLogs.length})</Text>
          {dayLogs.length === 0 ? (
            <Text style={styles.emptyCardText}>No meals logged yet today.</Text>
          ) : (
            dayLogs.map((log: FoodLog, idx: number) => (
              <TouchableOpacity
                key={log.id || idx}
                style={styles.loggedItemRow}
                onPress={() => setLogActionSheetState({ visible: true, log, mode: 'custom' })}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.mealItemName}>{log.name || log.food_name || 'Meal'}</Text>
                  <Text style={styles.mealItemMacros}>
                    {log.calories} kcal • P: {log.protein}g • C: {log.carbs}g • F: {log.fat}g
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    log.status === 'followed'
                      ? { backgroundColor: Colors.curryLeafTint }
                      : { backgroundColor: Colors.errorContainer }
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgeText,
                      log.status === 'followed'
                        ? { color: Colors.curryLeaf }
                        : { color: Colors.error }
                    ]}
                  >
                    {log.status === 'followed' ? 'Followed' : 'Custom'}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      </View>
    );
  };

  // Render Shopping Screen
  const renderShoppingScreen = () => {
    return (
      <View style={styles.tabContent}>
        <View style={styles.headerRow}>
          <Text style={styles.screenHeaderTitle}>Shopping</Text>
          <TouchableOpacity style={styles.bellBtn} onPress={() => Alert.alert('Notifications', 'All caught up!')}>
            <Feather name="bell" size={20} color={Colors.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.shoppingCard}>
          <View style={styles.shoppingIconBadge}>
            <Feather name="shopping-bag" size={28} color={Colors.clay} />
          </View>
          <Text style={styles.shoppingTitle}>Shopping lists are coming soon</Text>
          <Text style={styles.shoppingBody}>
            You'll be able to turn your weekly plan into a categorized grocery list right here — proteins, carbs, veggies and more, sorted and ready for the market.
          </Text>
        </View>
      </View>
    );
  };

  // Render Profile Screen
  const renderProfileScreen = () => {
    const prof = profile || {};

    const renderRow = (label: string, value: string | number | undefined) => (
      <View key={label} style={styles.profileRow}>
        <Text style={styles.profileRowLabel}>{label}</Text>
        <Text style={styles.profileRowValue}>{value ?? '—'}</Text>
      </View>
    );

    const capitalize = (str?: string) =>
      str ? str.charAt(0).toUpperCase() + str.slice(1) : '—';

    return (
      <View style={styles.tabContent}>
        <View style={styles.headerRow}>
          <Text style={styles.screenHeaderTitle}>Profile</Text>
          <TouchableOpacity style={styles.bellBtn} onPress={() => Alert.alert('Settings', 'Settings & preferences')}>
            <Feather name="settings" size={20} color={Colors.ink} />
          </TouchableOpacity>
        </View>

        {/* Daily Targets Card */}
        <View style={styles.card}>
          <Text style={styles.eyebrow}>DAILY TARGETS</Text>
          <View style={styles.profileTargetsRow}>
            <View style={styles.profileStat}>
              <Text style={[styles.profileStatValue, { color: Colors.turmericOnTint }]}>
                {Math.round(targets.calories || 2000)}
              </Text>
              <Text style={styles.profileStatLabel}>kcal</Text>
            </View>
            <View style={styles.profileStat}>
              <Text style={[styles.profileStatValue, { color: Colors.curryLeafOnTint }]}>
                {Math.round(targets.protein || 140)}g
              </Text>
              <Text style={styles.profileStatLabel}>Protein</Text>
            </View>
            <View style={styles.profileStat}>
              <Text style={[styles.profileStatValue, { color: Colors.turmericOnTint }]}>
                {Math.round(targets.carbs || 220)}g
              </Text>
              <Text style={styles.profileStatLabel}>Carbs</Text>
            </View>
            <View style={styles.profileStat}>
              <Text style={[styles.profileStatValue, { color: Colors.clay }]}>
                {Math.round(targets.fat || 60)}g
              </Text>
              <Text style={styles.profileStatLabel}>Fat</Text>
            </View>
          </View>
        </View>

        {/* Personal Details */}
        <Text style={styles.profileSectionTitle}>You</Text>
        <View style={styles.card}>
          {renderRow('Weight', prof.weight ? `${prof.weight} kg` : undefined)}
          {renderRow('Height', prof.height ? `${prof.height} cm` : undefined)}
          {renderRow('Age', prof.age ? `${prof.age} yrs` : undefined)}
          {renderRow('Gender', capitalize(prof.gender))}
        </View>

        {/* Preferences */}
        <Text style={styles.profileSectionTitle}>Plan preferences</Text>
        <View style={styles.card}>
          {renderRow(
            'Goal',
            (prof.goal && ({ fat_loss: 'Fat loss', muscle_gain: 'Muscle gain', maintenance: 'Maintenance' } as Record<string, string>)[
              prof.goal
            ]) || capitalize(prof.goal)
          )}
          {renderRow('Activity level', capitalize(prof.activity_level))}
          {renderRow(
            'Dietary preference',
            (prof.dietary_pref && ({ veg: 'Vegetarian', nonveg: 'Non-vegetarian', egg: 'Eggetarian' } as Record<string, string>)[
              prof.dietary_pref
            ]) || capitalize(prof.dietary_pref)
          )}
          {prof.dietary_pref === 'nonveg' &&
            renderRow(
              'Non-veg days',
              Array.isArray(prof.nonveg_days) && prof.nonveg_days.length > 0
                ? prof.nonveg_days.map(capitalize).join(', ')
                : 'None'
            )}
        </View>

        {/* Routine */}
        <Text style={styles.profileSectionTitle}>Routine</Text>
        <View style={styles.card}>
          {renderRow('Wake time', prof.wake_time)}
          {renderRow('Sleep time', prof.sleep_time)}
          {renderRow(
            'Cooking time',
            prof.cooking_time_mins ? `${prof.cooking_time_mins} min` : undefined
          )}
          {renderRow(
            'Weekly budget',
            prof.weekly_budget_inr ? `₹${prof.weekly_budget_inr}` : undefined
          )}
        </View>

        {/* Beta Testing & App Version */}
        <Text style={styles.profileSectionTitle}>Beta Testing</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.testerIdBlock}
            onPress={handleCopyTesterId}
            activeOpacity={0.7}
          >
            <Text style={styles.profileRowLabel}>Tester ID</Text>
            <Text style={styles.testerIdValue} selectable>
              {userId || 'Not available'}
            </Text>
            <Text
              style={[
                styles.testerIdHint,
                copyFeedback === 'copied' && { color: Colors.success },
                copyFeedback === 'failed' && { color: Colors.error }
              ]}
            >
              {copyFeedback === 'copied'
                ? 'Copied to clipboard!'
                : copyFeedback === 'failed'
                ? 'Copy failed — long-press to select'
                : 'Tap to copy'}
            </Text>
          </TouchableOpacity>

          <View style={styles.profileRow}>
            <Text style={styles.profileRowLabel}>App version</Text>
            <Text style={styles.profileRowValue}>
              {Constants.expoConfig?.version || '1.0.0-beta.1'}
            </Text>
          </View>
        </View>

        {/* Reset App */}
        <View style={{ marginTop: Spacing.lg, marginBottom: Spacing.xl }}>
          <TouchableOpacity
            style={styles.resetButton}
            onPress={() => {
              Alert.alert(
                'Reset App',
                'Are you sure you want to sign out and start over with onboarding?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Reset', style: 'destructive', onPress: onReset }
                ]
              );
            }}
          >
            <Feather name="log-out" size={16} color={Colors.error} style={{ marginRight: 6 }} />
            <Text style={styles.resetButtonText}>Sign Out & Reset App</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Main Content Area */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 80 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'plan' && renderPlanScreen()}
        {activeTab === 'progress' && renderProgressScreen()}
        {activeTab === 'shopping' && renderShoppingScreen()}
        {activeTab === 'profile' && renderProfileScreen()}
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={[styles.bottomNav, { height: 60 + insets.bottom, paddingBottom: insets.bottom }]}>
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => handleTabPress('plan')}
          activeOpacity={0.8}
        >
          <Text style={activeTab === 'plan' ? styles.navIconActive : styles.navIconInactive}>
            🥗
          </Text>
          <Text style={activeTab === 'plan' ? styles.navLabelActive : styles.navLabelInactive}>
            Plan
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => handleTabPress('progress')}
          activeOpacity={0.8}
        >
          <Text style={activeTab === 'progress' ? styles.navIconActive : styles.navIconInactive}>
            📊
          </Text>
          <Text style={activeTab === 'progress' ? styles.navLabelActive : styles.navLabelInactive}>
            Progress
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => handleTabPress('shopping')}
          activeOpacity={0.8}
        >
          <Feather
            name="shopping-bag"
            size={20}
            color={activeTab === 'shopping' ? Colors.primaryContainer : Colors.textMuted}
          />
          <Text style={activeTab === 'shopping' ? styles.navLabelActive : styles.navLabelInactive}>
            Shopping
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => handleTabPress('profile')}
          activeOpacity={0.8}
        >
          <Text style={activeTab === 'profile' ? styles.navIconActive : styles.navIconInactive}>
            👤
          </Text>
          <Text style={activeTab === 'profile' ? styles.navLabelActive : styles.navLabelInactive}>
            Profile
          </Text>
        </TouchableOpacity>
      </View>

      {/* Modals */}
      <CustomLogModal
        visible={customLogModalState.visible}
        mealType={customLogModalState.mealType}
        mealLabel={customLogModalState.mealLabel}
        selectedDay={customLogModalState.day}
        getRealDateForWeekday={getRealDateForWeekday}
        initialEditLog={customLogModalState.initialEditLog}
        userId={userId}
        onClose={() => setCustomLogModalState((prev: any) => ({ ...prev, visible: false }))}
        onLogged={() => fetchDayLogs()}
      />

      <SwapModal
        visible={swapModalState.visible}
        item={swapModalState.item}
        userId={userId}
        onClose={() => setSwapModalState({ visible: false, item: null })}
        onSwapConfirmed={handleSwapConfirmed}
      />

      <RecipeFormModal
        visible={recipeFormState.visible}
        userId={userId}
        editRecipe={recipeFormState.editRecipe}
        onClose={() => setRecipeFormState({ visible: false, editRecipe: null })}
        onSaved={() => fetchDayLogs()}
      />

      <RecipeDetailsModal
        visible={recipeDetailsState.visible}
        recipe={recipeDetailsState.recipe}
        onClose={() => setRecipeDetailsState({ visible: false, recipe: null })}
        onEdit={(rec: Recipe) => setRecipeFormState({ visible: true, editRecipe: rec })}
        onDelete={async (rec: Recipe) => {
          if (rec.id) {
            await deleteRecipe(rec.id, userId);
            fetchDayLogs();
          }
        }}
      />

      <FoodLogActionSheet
        visible={logActionSheetState.visible}
        log={logActionSheetState.log}
        mode={logActionSheetState.mode}
        onClose={() => setLogActionSheetState({ visible: false, log: null, mode: 'main' })}
        onDelete={async (log: FoodLog) => {
          if (log.id) {
            await deleteFoodLog(log.id, userId);
            fetchDayLogs();
          }
        }}
      />

      <FoodDetailsModal
        visible={foodDetailsState.visible}
        food={foodDetailsState.food}
        onClose={() => setFoodDetailsState({ visible: false, food: null })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background
  },
  scrollView: {
    flex: 1
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12
  },
  tabContent: {
    width: '100%'
  },
  screenHeaderTitle: {
    ...Typography.serifTitle,
    color: Colors.ink,
    marginBottom: Spacing.md
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md
  },
  bellBtn: {
    padding: 8
  },
  dayChipsScroll: {
    marginBottom: Spacing.sm
  },
  dayChipsContent: {
    gap: 8,
    paddingVertical: 4
  },
  macroSummaryCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.md,
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginBottom: Spacing.md
  },
  eyebrowRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  eyebrow: {
    ...Typography.sansMacro,
    color: Colors.textMuted
  },
  mealSectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
    overflow: 'hidden'
  },
  mealItemsContainer: {
    padding: Spacing.md
  },
  mealItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.outlineVariant
  },
  mealItemName: {
    ...Typography.serifDish,
    color: Colors.ink
  },
  mealItemQty: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 2
  },
  mealItemMacros: {
    ...Typography.sansMacro,
    color: Colors.clay,
    marginTop: 4
  },
  mealItemActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6
  },
  swapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2
  },
  swapBtnText: {
    ...Typography.sansCaption,
    color: Colors.clay
  },
  logPillsWrapper: {
    width: 140,
    marginLeft: 8
  },
  customLogRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.outlineVariant
  },
  customBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  customBadge: {
    ...Typography.sansCaption,
    fontSize: 10,
    backgroundColor: Colors.turmericTint,
    color: Colors.turmericOnTint,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4
  },
  addSlotLogBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    marginTop: 4
  },
  addSlotLogText: {
    ...Typography.sansButton,
    color: Colors.clay
  },
  adherenceCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.lg,
    alignItems: 'center',
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginBottom: Spacing.md
  },
  adherenceTitle: {
    ...Typography.sansCaption,
    color: Colors.textMuted
  },
  adherencePct: {
    fontFamily: 'DMSans_600SemiBold',
    fontSize: 48,
    color: Colors.clay,
    marginVertical: 4
  },
  adherenceMsg: {
    ...Typography.sansBody,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 16
  },
  daysLetterRow: {
    flexDirection: 'row',
    gap: 12
  },
  dayLetterCol: {
    alignItems: 'center',
    gap: 4
  },
  dayAdherenceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.outlineVariant
  },
  dayAdherenceDotActive: {
    backgroundColor: Colors.clay
  },
  dayLetterText: {
    ...Typography.sansCaption,
    color: Colors.textMuted
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.md,
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginBottom: Spacing.md
  },
  cardHeaderTitle: {
    ...Typography.serifDish,
    color: Colors.ink,
    marginBottom: 12
  },
  emptyCardText: {
    ...Typography.sansBody,
    color: Colors.textMuted,
    paddingVertical: 8
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: Spacing.md
  },
  quickActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radius.button,
    backgroundColor: Colors.primaryContainer,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center'
  },
  quickActionText: {
    ...Typography.sansButton,
    color: Colors.white
  },
  loggedItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.outlineVariant
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill
  },
  statusBadgeText: {
    ...Typography.sansCaption,
    fontFamily: 'Manrope_600SemiBold'
  },
  shoppingCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginTop: Spacing.lg
  },
  shoppingIconBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.clayTint,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16
  },
  shoppingTitle: {
    ...Typography.serifTitle,
    fontSize: 20,
    color: Colors.ink,
    marginBottom: 8,
    textAlign: 'center'
  },
  shoppingBody: {
    ...Typography.sansBody,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22
  },
  profileTargetsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12
  },
  profileStat: {
    alignItems: 'center'
  },
  profileStatValue: {
    ...Typography.serifSection,
    fontSize: 22
  },
  profileStatLabel: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 2
  },
  profileSectionTitle: {
    ...Typography.serifSection,
    fontSize: 18,
    color: Colors.ink,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.outlineVariant
  },
  profileRowLabel: {
    ...Typography.sansBody,
    color: Colors.textSecondary
  },
  profileRowValue: {
    ...Typography.labelLg,
    color: Colors.ink
  },
  testerIdBlock: {
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.outlineVariant
  },
  testerIdValue: {
    ...Typography.sansMacro,
    fontSize: 13,
    color: Colors.ink,
    marginTop: 4
  },
  testerIdHint: {
    ...Typography.sansCaption,
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 4
  },
  resetButton: {
    height: 48,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: Colors.error,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center'
  },
  resetButtonText: {
    ...Typography.sansButton,
    color: Colors.error
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderTopWidth: 0.5,
    borderTopColor: Colors.outlineVariant,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0
  },
  navItem: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 3
  },
  navIconActive: {
    fontSize: 20
  },
  navIconInactive: {
    fontSize: 20,
    opacity: 0.5
  },
  navLabelActive: {
    ...Typography.sansCaption,
    fontSize: 11,
    color: Colors.primaryContainer,
    fontFamily: 'Manrope_600SemiBold'
  },
  navLabelInactive: {
    ...Typography.sansCaption,
    fontSize: 11,
    color: Colors.textMuted
  }
});
