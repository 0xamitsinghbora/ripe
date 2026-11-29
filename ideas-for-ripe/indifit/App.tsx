import * as React from 'react';
import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Animated,
  Easing,
  ActivityIndicator,
  Alert,
  StyleSheet
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import {
  useFonts,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold
} from '@expo-google-fonts/manrope';
import {
  Fraunces_500Medium,
  Fraunces_600SemiBold
} from '@expo-google-fonts/fraunces';
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold
} from '@expo-google-fonts/dm-sans';

import { Colors } from './src/constants/theme';
import OnboardingScreen from './src/screens/OnboardingScreen';
import HomeScreen from './src/screens/HomeScreen';
import {
  signInAnonymously,
  onAuthStateChanged
} from './src/services/auth';
import {
  getMealPlan,
  getProfile,
  generateMealPlan
} from './src/services/api';
import { MealPlan } from './src/types';

SplashScreen.preventAutoHideAsync();

type AppState = 'splash' | 'onboarding' | 'generating' | 'home';

const GENERATING_MESSAGES = [
  'This usually takes 30-60 seconds',
  'Calculating optimal macros...',
  'Finding the best recipes...',
  'Almost there...'
];

export default function App() {
  const [appState, setAppState] = useState<AppState>('splash');
  const [userId, setUserId] = useState<string | null>(null);
  const [mealPlan, setMealPlan] = useState<MealPlan | null>(null);

  // Splash and generating animations
  const splashTitleAnim = useRef(new Animated.Value(0)).current;
  const splashTaglineAnim = useRef(new Animated.Value(0)).current;
  const splashLoaderAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const messageFadeAnim = useRef(new Animated.Value(1)).current;
  const [generatingMessageIndex, setGeneratingMessageIndex] = useState(0);

  const [fontsLoaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Fraunces_500Medium,
    Fraunces_600SemiBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
    DMSans_600SemiBold: DMSans_700Bold
  });

  // Hide native splash once fonts are ready
  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  // Splash animation triggers
  useEffect(() => {
    if (appState === 'splash') {
      Animated.sequence([
        Animated.timing(splashTitleAnim, {
          toValue: 1,
          duration: 400,
          easing: Easing.out(Easing.back(1.5)),
          useNativeDriver: true
        }),
        Animated.timing(splashTaglineAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true
        })
      ]).start();

      const loaderTimer = setTimeout(() => {
        Animated.timing(splashLoaderAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true
        }).start();
      }, 1300);

      return () => clearTimeout(loaderTimer);
    } else if (appState === 'generating') {
      // Pulse animation
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.08,
            duration: 600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true
          })
        ])
      );
      loop.start();

      // Cycle message
      const messageInterval = setInterval(() => {
        Animated.sequence([
          Animated.timing(messageFadeAnim, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true
          })
        ]).start(() => {
          setGeneratingMessageIndex((prev: number) => (prev + 1) % GENERATING_MESSAGES.length);
          Animated.timing(messageFadeAnim, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true
          }).start();
        });
      }, 2500);

      return () => {
        loop.stop();
        clearInterval(messageInterval);
      };
    }
  }, [appState]);

  // Auth initialization
  useEffect(() => {
    let authSub: (() => void) | null = null;

    const initAuth = async () => {
      try {
        const user = await signInAnonymously();
        setUserId(user.uid);
      } catch (err) {
        console.log('Auth initialization error:', err);
      }
    };

    authSub = onAuthStateChanged((user) => {
      if (user) {
        setUserId(user.uid);
      }
    });

    initAuth();

    // Fallback if boot routing takes too long
    const timeout = setTimeout(() => {
      setAppState((curr: AppState) => (curr === 'splash' ? 'onboarding' : curr));
    }, 10000);

    return () => {
      clearTimeout(timeout);
      if (authSub) authSub();
    };
  }, []);

  // Boot Routing once user ID is ready
  useEffect(() => {
    if (!userId || appState !== 'splash') return;

    let isCancelled = false;

    const routeFromBoot = async () => {
      try {
        const [planRes, profileRes] = await Promise.all([
          getMealPlan(userId).catch(() => null),
          getProfile(userId).catch(() => null)
        ]);

        if (isCancelled) return;

        if (planRes && planRes.plan_exists) {
          setMealPlan(planRes);
          setAppState('home');
        } else if (profileRes) {
          try {
            await generateMealPlan(userId);
          } catch (err) {
            console.log('Boot regen request error (proceeding to poll):', err);
          }
          setAppState('generating');
        } else {
          setAppState('onboarding');
        }
      } catch (err) {
        console.log('Boot routing error:', err);
        if (!isCancelled) setAppState('onboarding');
      }
    };

    routeFromBoot();

    return () => {
      isCancelled = true;
    };
  }, [userId, appState]);

  // Polling during 'generating' state
  useEffect(() => {
    if (appState !== 'generating' || !userId) return;

    let attempts = 0;
    const maxAttempts = 18; // 3 minutes total

    const pollInterval = setInterval(async () => {
      attempts += 1;
      try {
        const res = await getMealPlan(userId);
        if (res && res.plan_exists) {
          clearInterval(pollInterval);
          setMealPlan(res);
          setAppState('home');
        } else if (attempts >= maxAttempts) {
          clearInterval(pollInterval);
          Alert.alert(
            'Taking longer than expected',
            "We couldn't fetch your plan. Please check your connection and try again."
          );
          setAppState('onboarding');
        }
      } catch (err) {
        console.log('Polling meal plan error:', err);
      }
    }, 10000);

    return () => clearInterval(pollInterval);
  }, [appState, userId]);

  // Refresh Meal Plan
  const refreshMealPlan = async () => {
    if (!userId) return;
    try {
      const plan = await getMealPlan(userId);
      setMealPlan(plan);
    } catch (err) {
      console.log('Error refreshing meal plan:', err);
    }
  };

  // Reset App / Sign out
  const handleResetApp = async () => {
    try {
      setMealPlan(null);
      setAppState('onboarding');
      const newUser = await signInAnonymously();
      setUserId(newUser.uid);
    } catch (err) {
      console.log('Error resetting app:', err);
    }
  };

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider style={{ flex: 1 }}>
      {appState === 'splash' && (
        <View style={styles.container}>
          <StatusBar style="light" />
          <LinearGradient
            colors={[Colors.clay, Colors.clayPressed]}
            style={styles.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
          />

          <View style={styles.splashContent}>
            <Animated.Text
              style={[
                styles.splashLogoText,
                {
                  opacity: splashTitleAnim,
                  transform: [
                    {
                      scale: splashTitleAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.8, 1]
                      })
                    }
                  ]
                }
              ]}
            >
              IndiFit
            </Animated.Text>

            <Animated.Text
              style={[
                styles.splashTagline,
                { opacity: splashTaglineAnim }
              ]}
            >
              A diet plan you can actually follow.
            </Animated.Text>

            <Animated.View
              style={[
                styles.splashLoader,
                { opacity: splashLoaderAnim }
              ]}
            >
              <ActivityIndicator size="small" color={Colors.white} />
              <Text style={styles.splashLoaderText}>Loading your plan...</Text>
            </Animated.View>
          </View>
        </View>
      )}

      {appState === 'generating' && (
        <View style={[styles.container, { backgroundColor: Colors.base }]}>
          <StatusBar style="dark" />
          <View style={styles.content}>
            <Text style={styles.logoText}>IndiFit</Text>
            <Text style={styles.generatingText}>Creating your personalized diet plan...</Text>

            <View style={styles.loadingContainer}>
              <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                <ActivityIndicator size="large" color={Colors.clay} style={styles.spinner} />
              </Animated.View>

              <Animated.Text
                style={[styles.loadingText, { opacity: messageFadeAnim }]}
              >
                {GENERATING_MESSAGES[generatingMessageIndex]}
              </Animated.Text>
            </View>
          </View>
        </View>
      )}

      {appState === 'onboarding' && (
        <View style={styles.container}>
          <StatusBar style="dark" />
          <OnboardingScreen
            userId={userId || ''}
            onComplete={() => {
              if (userId) generateMealPlan(userId).catch(() => null);
              setAppState('generating');
            }}
          />
        </View>
      )}

      {appState === 'home' && mealPlan && (
        <HomeScreen
          mealPlan={mealPlan}
          userId={userId || ''}
          onRefresh={refreshMealPlan}
          onReset={handleResetApp}
        />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative'
  },
  gradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40
  },
  logoText: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 40,
    color: Colors.ink,
    marginBottom: 20,
    letterSpacing: 0.5
  },
  generatingText: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 18,
    color: Colors.ink,
    textAlign: 'center',
    marginBottom: 40
  },
  loadingContainer: {
    alignItems: 'center',
    marginTop: 40
  },
  spinner: {
    marginBottom: 16
  },
  loadingText: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 14,
    color: Colors.textSecondary,
    fontStyle: 'italic'
  },
  splashContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  splashLogoText: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 44,
    color: Colors.white,
    letterSpacing: 0.5
  },
  splashTagline: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 12,
    textAlign: 'center'
  },
  splashLoader: {
    marginTop: 36,
    alignItems: 'center'
  },
  splashLoaderText: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 10
  }
});
