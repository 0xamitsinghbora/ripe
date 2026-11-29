import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';
import { PrimaryButton } from '../components/UI';
import { getNutritionPreview } from '../services/api';
import { NutritionPreview, OnboardingProfile } from '../types';

export interface TargetsScreenProps {
  profile: Partial<OnboardingProfile>;
  onContinue: () => void;
}

const GOAL_PHRASES: Record<string, string> = {
  fat_loss: 'to lose fat',
  muscle_gain: 'to build muscle',
  maintenance: 'to maintain your weight'
};

export default function TargetsScreen({ profile, onContinue }: TargetsScreenProps) {
  const [loading, setLoading] = useState(true);
  const [targets, setTargets] = useState<NutritionPreview | null>(null);

  useEffect(() => {
    let isMounted = true;
    getNutritionPreview(profile)
      .then((data) => {
        if (isMounted) {
          setTargets(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.log('Error fetching nutrition preview:', err);
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [profile]);

  const goalText = profile.goal ? GOAL_PHRASES[profile.goal] || '' : '';
  const roundedTdee = targets ? Math.round(targets.tdee) : null;
  const roundedTarget = targets ? Math.round(targets.calorie_target) : null;
  const weeksToGoal = targets?.weeks_to_goal != null ? Math.round(targets.weeks_to_goal) : null;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>Your Targets</Text>
        <Text style={styles.subtitle}>Based on the details you shared.</Text>

        {loading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={Colors.clay} />
            <Text style={styles.loadingText}>Calculating your targets…</Text>
          </View>
        ) : targets ? (
          <View>
            <View style={styles.card}>
              <View style={styles.metric}>
                <Text style={styles.metricLabel}>Your maintenance calories (TDEE)</Text>
                <Text style={styles.metricValue}>{roundedTdee}</Text>
                <Text style={styles.metricUnit}>calories / day</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.metric}>
                <Text style={styles.metricLabel}>
                  Your daily target {goalText ? `${goalText}` : ''}
                </Text>
                <Text style={styles.metricValue}>{roundedTarget}</Text>
                <Text style={styles.metricUnit}>calories / day</Text>
              </View>
            </View>

            {weeksToGoal != null ? (
              <Text style={styles.timeline}>
                ~{weeksToGoal} {weeksToGoal === 1 ? 'week' : 'weeks'} to reach your goal
              </Text>
            ) : null}

            <Text style={styles.explainer}>
              TDEE (Total Daily Energy Expenditure) is roughly the number of calories your body burns in a day to stay at your current weight.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.fallbackText}>
              We couldn't load your targets right now — no worries, your plan is already on its way.
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.bottomSection}>
        {!loading && <PrimaryButton label="Continue →" onPress={onContinue} />}
      </View>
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
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 40
  },
  title: {
    ...Typography.serifTitle,
    color: Colors.ink,
    marginTop: 24
  },
  subtitle: {
    ...Typography.sansBody,
    color: Colors.textMuted,
    marginTop: 8
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    borderWidth: 0.5,
    borderColor: Colors.border,
    paddingVertical: 24,
    paddingHorizontal: 20,
    marginTop: 24
  },
  metric: {
    alignItems: 'center'
  },
  metricLabel: {
    ...Typography.sansBody,
    color: Colors.textSecondary,
    textAlign: 'center'
  },
  metricValue: {
    fontFamily: 'DMSans_600SemiBold',
    fontSize: 44,
    lineHeight: 50,
    color: Colors.ink,
    marginTop: 6
  },
  metricUnit: {
    ...Typography.sansCaption,
    color: Colors.textMuted
  },
  divider: {
    height: 0.5,
    backgroundColor: Colors.border,
    marginVertical: 20
  },
  timeline: {
    ...Typography.serifSection,
    color: Colors.clay,
    textAlign: 'center',
    marginTop: 20
  },
  explainer: {
    ...Typography.sansBody,
    color: Colors.textMuted,
    marginTop: 20
  },
  fallbackText: {
    ...Typography.sansBody,
    color: Colors.textSecondary,
    textAlign: 'center'
  },
  loadingCard: {
    marginTop: 48,
    alignItems: 'center',
    justifyContent: 'center'
  },
  loadingText: {
    ...Typography.sansBody,
    color: Colors.textMuted,
    marginTop: 16
  },
  bottomSection: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    paddingTop: 12,
    backgroundColor: Colors.background
  }
});
