import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  StyleSheet,
  KeyboardTypeOptions,
  ViewStyle,
  StyleProp
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';

export interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  style
}: PrimaryButtonProps) {
  const isDisabled = loading || disabled;

  return (
    <TouchableOpacity
      style={[
        styles.primaryButton,
        isDisabled && styles.primaryButtonDisabled,
        style
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator size="small" color={Colors.white} style={{ opacity: 0.8 }} />
      ) : (
        <Text style={styles.primaryButtonText}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

export interface GhostButtonProps {
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function GhostButton({ label, onPress, style }: GhostButtonProps) {
  return (
    <TouchableOpacity
      style={[styles.ghostButton, style]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={styles.ghostButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

export interface OptionCardProps {
  key?: React.Key;
  icon: keyof typeof Feather.glyphMap;
  title: string;
  description: string;
  selected?: boolean;
  onPress: () => void;
}

export function OptionCard({
  icon,
  title,
  description,
  selected = false,
  onPress
}: OptionCardProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.timing(scaleAnim, {
      toValue: 0.97,
      duration: 150,
      useNativeDriver: true
    }).start();
  };

  const handlePressOut = () => {
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 100,
      useNativeDriver: true
    }).start();
  };

  return (
    <TouchableOpacity
      style={{ width: '100%' }}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      activeOpacity={0.8}
    >
      <Animated.View
        style={[
          styles.optionCard,
          selected && styles.optionCardSelected,
          { transform: [{ scale: scaleAnim }] }
        ]}
      >
        <Feather
          name={icon}
          size={26}
          color={selected ? Colors.clay : Colors.ink}
          style={styles.optionCardIcon}
        />
        <View style={styles.optionCardContent}>
          <Text style={styles.optionCardTitle}>{title}</Text>
          <Text style={styles.optionCardDescription}>{description}</Text>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
}

export interface DayChipProps {
  key?: React.Key;
  label: string;
  active?: boolean;
  onPress: () => void;
}

export function DayChip({ label, active = false, onPress }: DayChipProps) {
  return (
    <TouchableOpacity
      style={[styles.dayChip, active ? styles.dayChipActive : styles.dayChipInactive]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={[styles.dayChipText, active ? styles.dayChipTextActive : styles.dayChipTextInactive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export interface MacroRowProps {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function MacroRow({ kcal, protein, carbs, fat }: MacroRowProps) {
  const renderItem = (value: number, label: string) => (
    <View style={styles.macroRowItem}>
      <Text style={styles.macroRowValue}>{Math.round(value)}</Text>
      <Text style={styles.macroRowLabel}>{label}</Text>
    </View>
  );

  return (
    <View style={styles.macroRow}>
      {renderItem(kcal, 'kcal')}
      <View style={styles.macroDivider} />
      {renderItem(protein, 'protein')}
      <View style={styles.macroDivider} />
      {renderItem(carbs, 'carbs')}
      <View style={styles.macroDivider} />
      {renderItem(fat, 'fat')}
    </View>
  );
}

export interface SectionHeaderProps {
  emoji: string;
  title: string;
  time?: string;
}

export function SectionHeader({ emoji, title, time }: SectionHeaderProps) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionHeaderLeft}>
        <Text style={styles.sectionHeaderEmoji}>{emoji}</Text>
        <Text style={styles.sectionHeaderTitle}>{title}</Text>
      </View>
      {time ? <Text style={styles.sectionHeaderTime}>{time}</Text> : null}
    </View>
  );
}

export interface MacroBarProps {
  label: string;
  value: number;
  max: number;
  color: string;
  animValue?: Animated.Value;
}

export function MacroBar({ label, value, max, color, animValue }: MacroBarProps) {
  const percentage = max > 0 ? Math.min((value / max) * 100, 100) : 0;

  let widthStyle: any;
  if (animValue) {
    widthStyle = {
      width: animValue.interpolate({
        inputRange: [0, 1],
        outputRange: ['0%', `${percentage}%`]
      })
    };
  } else {
    widthStyle = {
      width: `${percentage}%`
    };
  }

  return (
    <View style={styles.macroBarContainer}>
      <View style={styles.macroBarHeader}>
        <Text style={styles.macroBarLabel}>{label}</Text>
        <Text style={styles.macroBarPercentage}>
          {Math.round(value)}g / {Math.round(max)}g ({Math.round(percentage)}%)
        </Text>
      </View>
      <View style={styles.macroBarTrack}>
        <Animated.View style={[styles.macroBarFill, widthStyle, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

export interface InputFieldProps {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  suffix?: string;
}

export function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  suffix
}: InputFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.inputContainer}>
      {label ? <Text style={styles.inputLabel}>{label}</Text> : null}
      <View style={[styles.inputWrapper, isFocused && styles.inputWrapperFocused]}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={Colors.outline}
          keyboardType={keyboardType}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
        />
        {suffix ? (
          <View style={styles.inputSuffix}>
            <Text style={styles.inputSuffixText}>{suffix}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export interface LogPillsProps {
  status?: string;
  selectedStatus?: string;
  onSelect: (status: 'followed' | 'skipped') => void;
}

export function LogPills({ status, selectedStatus, onSelect }: LogPillsProps) {
  const effectiveStatus = selectedStatus !== undefined ? selectedStatus : status;

  const followedScale = useRef(new Animated.Value(1)).current;
  const skippedScale = useRef(new Animated.Value(1)).current;

  const scales = {
    followed: followedScale,
    skipped: skippedScale
  };

  const handleSelect = (choice: 'followed' | 'skipped') => {
    onSelect(choice);
    const targetScale = scales[choice];
    Animated.sequence([
      Animated.timing(targetScale, { toValue: 0.95, duration: 100, useNativeDriver: true }),
      Animated.timing(targetScale, { toValue: 1.05, duration: 100, useNativeDriver: true }),
      Animated.timing(targetScale, { toValue: 1, duration: 80, useNativeDriver: true })
    ]).start();
  };

  const renderPill = (label: string, choice: 'followed' | 'skipped', activeColor: string) => {
    let isActive = effectiveStatus === choice;
    if (!isActive && choice === 'skipped' && effectiveStatus === 'not_followed') {
      isActive = true;
    }

    return (
      <Animated.View
        key={choice}
        style={{ flex: 1, transform: [{ scale: scales[choice] }] }}
      >
        <TouchableOpacity
          style={[
            styles.logPill,
            isActive
              ? { backgroundColor: activeColor, borderColor: activeColor }
              : styles.logPillInactive,
            { width: '100%' }
          ]}
          onPress={() => handleSelect(choice)}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.logPillText,
              isActive ? styles.logPillTextActive : styles.logPillTextInactive
            ]}
          >
            {label}
          </Text>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  return (
    <View style={styles.logPillsRow}>
      {renderPill('Followed', 'followed', '#2E7D32')}
      {renderPill('Skipped', 'skipped', Colors.error)}
    </View>
  );
}

const styles = StyleSheet.create({
  primaryButton: {
    width: '100%',
    height: 52,
    borderRadius: Radius.button,
    backgroundColor: Colors.primaryContainer,
    justifyContent: 'center',
    alignItems: 'center'
  },
  primaryButtonDisabled: {
    opacity: 0.5
  },
  primaryButtonText: {
    fontFamily: 'DMSans_600SemiBold',
    fontSize: 16,
    color: Colors.white
  },
  ghostButton: {
    width: '100%',
    height: 52,
    borderRadius: Radius.button,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Colors.primaryContainer,
    justifyContent: 'center',
    alignItems: 'center'
  },
  ghostButtonText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    color: Colors.primaryContainer
  },
  optionCard: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.card,
    borderWidth: 0.5,
    borderColor: Colors.outlineVariant,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center'
  },
  optionCardSelected: {
    borderWidth: 1.5,
    borderColor: Colors.primaryContainer,
    backgroundColor: Colors.clayTint
  },
  optionCardIcon: {
    marginRight: Spacing.md
  },
  optionCardContent: {
    flex: 1
  },
  optionCardTitle: {
    ...Typography.serifDish,
    color: Colors.onSurface
  },
  optionCardDescription: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    marginTop: 2
  },
  dayChip: {
    height: 36,
    minWidth: 44,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center'
  },
  dayChipActive: {
    backgroundColor: Colors.primaryContainer
  },
  dayChipInactive: {
    backgroundColor: Colors.surface,
    borderWidth: 0.5,
    borderColor: Colors.outlineVariant
  },
  dayChipText: {
    ...Typography.sansMacro
  },
  dayChipTextActive: {
    color: Colors.white
  },
  dayChipTextInactive: {
    color: Colors.onSurfaceVariant
  },
  macroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  macroRowItem: {
    alignItems: 'center'
  },
  macroRowValue: {
    ...Typography.labelLg,
    color: Colors.primaryContainer
  },
  macroRowLabel: {
    ...Typography.labelSm,
    color: Colors.textMuted,
    marginTop: 2
  },
  macroDivider: {
    width: 1,
    height: 24,
    backgroundColor: Colors.outlineVariant
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLow,
    paddingVertical: 8,
    paddingHorizontal: 16
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  sectionHeaderEmoji: {
    ...Typography.labelLg,
    marginRight: 8
  },
  sectionHeaderTitle: {
    ...Typography.labelLg,
    color: Colors.onSurface
  },
  sectionHeaderTime: {
    ...Typography.labelSm,
    color: Colors.textMuted
  },
  macroBarContainer: {
    marginBottom: 8
  },
  macroBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4
  },
  macroBarLabel: {
    ...Typography.labelSm,
    color: Colors.onSurface
  },
  macroBarPercentage: {
    ...Typography.labelSm,
    color: Colors.textMuted
  },
  macroBarTrack: {
    height: 6,
    borderRadius: Radius.pill,
    backgroundColor: Colors.barTrack,
    width: '100%',
    overflow: 'hidden'
  },
  macroBarFill: {
    height: '100%',
    borderRadius: Radius.pill
  },
  inputContainer: {
    marginBottom: Spacing.md,
    width: '100%'
  },
  inputLabel: {
    ...Typography.sansCaption,
    color: Colors.onSurfaceVariant,
    marginBottom: 6
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.input,
    borderWidth: 0.5,
    borderColor: Colors.outlineVariant,
    paddingHorizontal: 16
  },
  inputWrapperFocused: {
    borderWidth: 1.5,
    borderColor: Colors.primaryContainer
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    ...Typography.sansBody,
    fontSize: 16,
    color: Colors.onSurface
  },
  inputSuffix: {
    marginLeft: 8
  },
  inputSuffixText: {
    ...Typography.sansBody,
    color: Colors.textMuted
  },
  logPillsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8
  },
  logPill: {
    flex: 1,
    height: 36,
    borderRadius: Radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1
  },
  logPillInactive: {
    backgroundColor: 'transparent',
    borderColor: Colors.outlineVariant
  },
  logPillText: {
    ...Typography.labelSm,
    fontFamily: 'Manrope_600SemiBold'
  },
  logPillTextActive: {
    color: Colors.white
  },
  logPillTextInactive: {
    color: Colors.onSurfaceVariant
  }
});
