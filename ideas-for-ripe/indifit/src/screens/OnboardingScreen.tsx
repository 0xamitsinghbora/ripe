import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Animated,
  Easing,
  Alert,
  StyleSheet
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { Slider } from '@miblanchard/react-native-slider';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';
import {
  OptionCard,
  PrimaryButton,
  InputField,
  DayChip
} from '../components/UI';
import TargetsScreen from './TargetsScreen';
import { submitOnboarding } from '../services/api';
import {
  FitnessGoal,
  ActivityLevel,
  DietPreference,
  OnboardingProfile
} from '../types';

export interface OnboardingScreenProps {
  userId: string;
  onComplete: (data: OnboardingProfile) => void;
}

const TOTAL_STEPS = 6;

const WEEKDAYS = [
  { key: 'monday', label: 'Mon' },
  { key: 'tuesday', label: 'Tue' },
  { key: 'wednesday', label: 'Wed' },
  { key: 'thursday', label: 'Thu' },
  { key: 'friday', label: 'Fri' },
  { key: 'saturday', label: 'Sat' },
  { key: 'sunday', label: 'Sun' }
];

const ACTIVITY_OPTIONS: { id: ActivityLevel; title: string; desc: string }[] = [
  { id: 'sedentary', title: 'Sedentary', desc: 'Desk job, little movement' },
  { id: 'light', title: 'Lightly Active', desc: 'Some walking, standing throughout the day' },
  { id: 'moderate', title: 'Moderately Active', desc: 'On feet often, active job or lots of walking' },
  { id: 'active', title: 'Very Active', desc: 'Physical labor or heavy daily exertion' }
];

export default function OnboardingScreen({ userId, onComplete }: OnboardingScreenProps) {
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showTargets, setShowTargets] = useState(false);

  const [formData, setFormData] = useState<OnboardingProfile>({
    goal: '',
    age: '',
    gender: '',
    weight: '',
    height: '',
    goal_weight: '',
    activityLevel: '',
    dietPreference: '',
    nonVegDays: [],
    officeTiming: '09:00-18:00',
    cookingTime: 30,
    weeklyBudget: '2000',
    wakeTime: '07:00',
    sleepTime: '23:00'
  });

  const progressAnim = useRef(new Animated.Value(step / TOTAL_STEPS)).current;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: step / TOTAL_STEPS,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false
    }).start();
  }, [step]);

  const updateField = <K extends keyof OnboardingProfile>(field: K, value: OnboardingProfile[K]) => {
    setFormData((prev: OnboardingProfile) => ({ ...prev, [field]: value }));
  };

  const toggleNonVegDay = (dayKey: string) => {
    setFormData((prev: OnboardingProfile) => {
      const exists = prev.nonVegDays.includes(dayKey);
      const updated = exists
        ? prev.nonVegDays.filter((d: string) => d !== dayKey)
        : [...prev.nonVegDays, dayKey];
      return { ...prev, nonVegDays: updated };
    });
  };

  const getGoalWeightError = (): string | null => {
    if (formData.goal === 'fat_loss' && formData.goal_weight) {
      const gw = parseFloat(formData.goal_weight);
      const w = parseFloat(formData.weight);
      if (isNaN(gw)) return 'Enter a valid goal weight';
      if (!isNaN(w) && gw >= w) return 'Goal weight must be less than your current weight';
    }
    return null;
  };

  const canProceed = (): boolean => {
    switch (step) {
      case 1:
        return formData.goal !== '';
      case 2:
        if (!formData.age || !formData.gender || !formData.weight || !formData.height) return false;
        if (formData.goal === 'fat_loss') {
          if (!formData.goal_weight || getGoalWeightError()) return false;
        }
        return true;
      case 3:
        return formData.activityLevel !== '';
      case 4:
        if (!formData.dietPreference) return false;
        if (formData.dietPreference === 'nonveg' && formData.nonVegDays.length === 0) return false;
        return true;
      case 5:
      case 6:
        return true;
      default:
        return false;
    }
  };

  const getHintMessage = (): string | null => {
    if (canProceed()) return null;
    switch (step) {
      case 1:
        return 'Select a goal to continue';
      case 2:
        if (!formData.age || !formData.gender || !formData.weight || !formData.height) {
          return 'Fill in your age, gender, weight, and height to continue';
        }
        if (formData.goal === 'fat_loss') {
          if (!formData.goal_weight) return 'Enter your goal weight to continue';
          return getGoalWeightError();
        }
        return null;
      case 3:
        return 'Select your activity level to continue';
      case 4:
        if (!formData.dietPreference) return 'Select a diet preference to continue';
        if (formData.dietPreference === 'nonveg' && formData.nonVegDays.length === 0) {
          return 'Select at least one non-veg day to continue';
        }
        return null;
      default:
        return null;
    }
  };

  const handleNext = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (step === TOTAL_STEPS) {
      if (!userId) {
        Alert.alert(
          'Connecting...',
          "We're setting up your session. Please check your connection and tap Continue again."
        );
        return;
      }

      setIsSubmitting(true);
      try {
        await submitOnboarding(userId, formData);
        setIsSubmitting(false);
        setShowTargets(true);
      } catch (err: any) {
        setIsSubmitting(false);
        console.log('Error submitting onboarding:', err);
        Alert.alert('Submission Error', 'Failed to submit profile. Please try again.');
      }
    } else {
      setStep((prev: number) => prev + 1);
    }
  };

  const handleBack = () => {
    if (step > 1) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setStep((prev: number) => prev - 1);
    }
  };

  const handleSkip = () => {
    if (step === 5) {
      setFormData((prev: OnboardingProfile) => ({
        ...prev,
        officeTiming: '09:00-18:00',
        cookingTime: 30,
        weeklyBudget: '2000'
      }));
      setStep(6);
    } else if (step === 6) {
      setFormData((prev: OnboardingProfile) => ({
        ...prev,
        wakeTime: '07:00',
        sleepTime: '23:00'
      }));
      handleNext();
    }
  };

  if (showTargets) {
    return (
      <TargetsScreen
        profile={formData}
        onContinue={() => onComplete(formData)}
      />
    );
  }

  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <View>
            <Text style={styles.stepTitle}>What's your fitness goal?</Text>
            <Text style={styles.stepSubtitle}>We'll build your plan around this.</Text>
            <View style={styles.optionsGroup}>
              <OptionCard
                icon="trending-up"
                title="Muscle Gain"
                description="Build strength and size"
                selected={formData.goal === 'muscle_gain'}
                onPress={() => updateField('goal', 'muscle_gain')}
              />
              <OptionCard
                icon="trending-down"
                title="Fat Loss"
                description="Lose fat, stay strong"
                selected={formData.goal === 'fat_loss'}
                onPress={() => updateField('goal', 'fat_loss')}
              />
              <OptionCard
                icon="activity"
                title="Maintenance"
                description="Maintain current physique"
                selected={formData.goal === 'maintenance'}
                onPress={() => updateField('goal', 'maintenance')}
              />
            </View>
          </View>
        );

      case 2:
        return (
          <View>
            <Text style={styles.stepTitle}>Your body stats</Text>
            <Text style={styles.stepSubtitle}>Used to calculate your exact calorie needs.</Text>

            {/* Gender Selection */}
            <Text style={styles.inputSectionLabel}>Gender</Text>
            <View style={styles.chipsRow}>
              {(['male', 'female'] as const).map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[styles.genderChip, formData.gender === g && styles.genderChipSelected]}
                  onPress={() => updateField('gender', g)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.genderChipText,
                      formData.gender === g && styles.genderChipTextSelected
                    ]}
                  >
                    {g === 'male' ? 'Male' : 'Female'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <InputField
              label="Age"
              value={formData.age}
              onChangeText={(text) => updateField('age', text)}
              placeholder="e.g. 24"
              suffix="yrs"
              keyboardType="numeric"
            />

            <InputField
              label="Weight"
              value={formData.weight}
              onChangeText={(text) => updateField('weight', text)}
              placeholder="e.g. 72"
              suffix="kg"
              keyboardType="numeric"
            />

            <InputField
              label="Height"
              value={formData.height}
              onChangeText={(text) => updateField('height', text)}
              placeholder="e.g. 175"
              suffix="cm"
              keyboardType="numeric"
            />

            {formData.goal === 'fat_loss' && (
              <InputField
                label="Goal weight"
                value={formData.goal_weight}
                onChangeText={(text) => updateField('goal_weight', text)}
                placeholder="e.g. 65"
                suffix="kg"
                keyboardType="numeric"
              />
            )}
          </View>
        );

      case 3:
        return (
          <View>
            <Text style={styles.stepTitle}>How active are you?</Text>
            <Text style={styles.stepSubtitle}>Outside of your gym sessions.</Text>
            <View style={styles.optionsGroup}>
              {ACTIVITY_OPTIONS.map((item) => {
                const isSelected = formData.activityLevel === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.radioCard, isSelected && styles.radioCardSelected]}
                    onPress={() => updateField('activityLevel', item.id)}
                    activeOpacity={0.8}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.radioTitle}>{item.title}</Text>
                      <Text style={styles.radioDesc}>{item.desc}</Text>
                    </View>
                    <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                      {isSelected && <View style={styles.radioDot} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );

      case 4:
        return (
          <View>
            <Text style={styles.stepTitle}>Your diet preference</Text>
            <Text style={styles.stepSubtitle}>We'll suggest meals you actually enjoy.</Text>

            <View style={styles.chipsRow}>
              {[
                { val: 'veg', label: 'Vegetarian' },
                { val: 'egg', label: 'Eggetarian' },
                { val: 'nonveg', label: 'Non-veg' }
              ].map((item) => (
                <TouchableOpacity
                  key={item.val}
                  style={[
                    styles.genderChip,
                    formData.dietPreference === item.val && styles.genderChipSelected
                  ]}
                  onPress={() => updateField('dietPreference', item.val as DietPreference)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.genderChipText,
                      formData.dietPreference === item.val && styles.genderChipTextSelected
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {formData.dietPreference === 'nonveg' && (
              <View style={styles.nonVegDaysContainer}>
                <Text style={styles.nonVegDaysTitle}>Which days do you eat non-veg?</Text>
                <View style={styles.weekdayChipsRow}>
                  {WEEKDAYS.map((d) => (
                    <DayChip
                      key={d.key}
                      label={d.label}
                      active={formData.nonVegDays.includes(d.key)}
                      onPress={() => toggleNonVegDay(d.key)}
                    />
                  ))}
                </View>
              </View>
            )}
          </View>
        );

      case 5:
        return (
          <View>
            <Text style={styles.stepTitle}>Your daily routine</Text>
            <Text style={styles.stepSubtitle}>Helps us plan meals around your day.</Text>

            <InputField
              label="Office / Work timing"
              value={formData.officeTiming}
              onChangeText={(text) => updateField('officeTiming', text)}
              placeholder="e.g. 09:00-18:00"
            />

            <View style={styles.sliderContainer}>
              <View style={styles.sliderHeader}>
                <Text style={styles.sliderLabel}>Cooking time per meal</Text>
                <Text style={styles.sliderValue}>{formData.cookingTime} mins</Text>
              </View>
              <Slider
                value={formData.cookingTime}
                onValueChange={(val: any) =>
                  updateField('cookingTime', Array.isArray(val) ? val[0] : val)
                }
                minimumValue={0}
                maximumValue={60}
                step={5}
                minimumTrackTintColor={Colors.clay}
                maximumTrackTintColor={Colors.barTrack}
                thumbTintColor={Colors.clay}
              />
            </View>

            <InputField
              label="Weekly food budget"
              value={formData.weeklyBudget}
              onChangeText={(text) => updateField('weeklyBudget', text)}
              placeholder="e.g. 2000"
              suffix="₹"
              keyboardType="numeric"
            />
          </View>
        );

      case 6:
        return (
          <View>
            <Text style={styles.stepTitle}>Your sleep schedule</Text>
            <Text style={styles.stepSubtitle}>Used to time your meals perfectly.</Text>

            <InputField
              label="Wake time"
              value={formData.wakeTime}
              onChangeText={(text) => updateField('wakeTime', text)}
              placeholder="e.g. 07:00"
            />

            <InputField
              label="Sleep time"
              value={formData.sleepTime}
              onChangeText={(text) => updateField('sleepTime', text)}
              placeholder="e.g. 23:00"
            />
          </View>
        );

      default:
        return null;
    }
  };

  const hint = getHintMessage();

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Top Header */}
      <View style={styles.topSection}>
        <View style={styles.navRow}>
          {step > 1 ? (
            <TouchableOpacity onPress={handleBack} style={styles.backButtonTop}>
              <Text style={styles.backButtonTextTop}>← Back</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 60 }} />
          )}

          <Text style={styles.stepIndicatorText}>
            Step {step} of {TOTAL_STEPS}
          </Text>

          <View style={{ width: 60 }} />
        </View>

        {/* Progress Bar */}
        <View style={styles.progressBarBg}>
          <Animated.View
            style={[
              styles.progressBarFill,
              {
                width: progressAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', '100%']
                })
              }
            ]}
          />
        </View>
      </View>

      {/* Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {renderStepContent()}
      </ScrollView>

      {/* Footer */}
      <View style={styles.bottomSection}>
        {(step === 5 || step === 6) && (
          <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
            <Text style={styles.skipButtonText}>Skip</Text>
          </TouchableOpacity>
        )}

        <View style={styles.continueHintContainer}>
          {hint ? <Text style={styles.continueHint}>{hint}</Text> : null}
        </View>

        <PrimaryButton
          label={
            step === TOTAL_STEPS
              ? isSubmitting
                ? 'Submitting...'
                : 'Calculate Targets →'
              : 'Continue →'
          }
          onPress={handleNext}
          disabled={!canProceed() || isSubmitting}
          loading={isSubmitting}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background
  },
  topSection: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16
  },
  navRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  backButtonTop: {
    paddingVertical: 6,
    paddingHorizontal: 4
  },
  backButtonTextTop: {
    ...Typography.sansButton,
    color: Colors.clay
  },
  stepIndicatorText: {
    ...Typography.labelSm,
    color: Colors.textMuted
  },
  progressBarBg: {
    height: 4,
    backgroundColor: Colors.outlineVariant,
    borderRadius: 2,
    overflow: 'hidden'
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.clay,
    borderRadius: 2
  },
  scrollView: {
    flex: 1
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 40
  },
  stepTitle: {
    ...Typography.serifTitle,
    color: Colors.ink,
    marginBottom: 8
  },
  stepSubtitle: {
    ...Typography.sansBody,
    color: Colors.textMuted,
    marginBottom: 24
  },
  optionsGroup: {
    gap: 12
  },
  inputSectionLabel: {
    ...Typography.sansCaption,
    color: Colors.onSurfaceVariant,
    marginBottom: 8
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20
  },
  genderChip: {
    flex: 1,
    height: 44,
    borderRadius: Radius.button,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center'
  },
  genderChipSelected: {
    borderColor: Colors.clay,
    backgroundColor: Colors.clayTint
  },
  genderChipText: {
    ...Typography.sansBody,
    color: Colors.ink
  },
  genderChipTextSelected: {
    color: Colors.clay,
    fontFamily: 'Manrope_600SemiBold'
  },
  radioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border
  },
  radioCardSelected: {
    borderColor: Colors.primaryContainer,
    backgroundColor: Colors.clayTint
  },
  radioTitle: {
    ...Typography.serifDish,
    color: Colors.ink
  },
  radioDesc: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 2
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.outlineVariant,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12
  },
  radioCircleSelected: {
    borderColor: Colors.clay
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.clay
  },
  nonVegDaysContainer: {
    marginTop: 12
  },
  nonVegDaysTitle: {
    ...Typography.sansCaption,
    color: Colors.textSecondary,
    marginBottom: 10
  },
  weekdayChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  sliderContainer: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    padding: Spacing.md,
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginBottom: Spacing.md
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12
  },
  sliderLabel: {
    ...Typography.sansBody,
    color: Colors.ink
  },
  sliderValue: {
    ...Typography.labelLg,
    color: Colors.clay
  },
  bottomSection: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    paddingTop: 8,
    backgroundColor: Colors.background
  },
  skipButton: {
    alignSelf: 'center',
    paddingVertical: 8,
    marginBottom: 4
  },
  skipButtonText: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    textDecorationLine: 'underline'
  },
  continueHintContainer: {
    minHeight: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6
  },
  continueHint: {
    ...Typography.sansCaption,
    color: Colors.chili,
    textAlign: 'center'
  }
});
