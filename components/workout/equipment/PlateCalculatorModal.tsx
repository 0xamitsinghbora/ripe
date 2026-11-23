import React, { useState, useMemo } from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  Pressable,
  TextInput as RNTextInput,
} from "react-native";
import { XIcon, DumbbellIcon } from "lucide-react-native";
import FullScreenModal from "../ui/FullScreenModal";
import Title from "../ui/Title";
import Text from "../ui/Text";
import Button from "../ui/Button";
import getColor from "@/lib/workout/getColor";
import PlateVisualizer from "./PlateVisualizer";
import {
  type BarbellSpec,
  type WeightUnit,
  STANDARD_BARBELLS_METRIC,
  STANDARD_BARBELLS_IMPERIAL,
  calculatePlateLoad,
  getDefaultBarbell,
} from "@/lib/workout/equipment";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

type PlateCalculatorModalProps = {
  visible: boolean;
  onClose: () => void;
  initialWeight?: number;
  unit: WeightUnit;
  onApplyWeight: (weight: number) => void;
};

export default function PlateCalculatorModal({
  visible,
  onClose,
  initialWeight,
  unit,
  onApplyWeight,
}: PlateCalculatorModalProps) {
  const getColor = useLegacyColor();
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  const barbells = unit === "lbs" ? STANDARD_BARBELLS_IMPERIAL : STANDARD_BARBELLS_METRIC;
  const [selectedBarbell, setSelectedBarbell] = useState<BarbellSpec>(() =>
    getDefaultBarbell(unit)
  );

  // Initialize target weight to initialWeight or barbell weight
  const [targetWeight, setTargetWeight] = useState<number>(() => {
    const fallback = selectedBarbell.weight;
    if (initialWeight && initialWeight >= selectedBarbell.weight) {
      return initialWeight;
    }
    return fallback;
  });

  const [inputStr, setInputStr] = useState<string>(String(targetWeight));

  // Stepper increment options
  const steppers = unit === "lbs" ? [5, 10, 20] : [2.5, 5, 10];

  const handleBarbellChange = (bar: BarbellSpec) => {
    setSelectedBarbell(bar);
    if (targetWeight < bar.weight) {
      setTargetWeight(bar.weight);
      setInputStr(String(bar.weight));
    }
  };

  const handleAdjustWeight = (delta: number) => {
    const newWeight = Math.max(selectedBarbell.weight, Math.round((targetWeight + delta) * 100) / 100);
    setTargetWeight(newWeight);
    setInputStr(String(newWeight));
  };

  const handleInputChange = (text: string) => {
    setInputStr(text);
    const parsed = parseFloat(text);
    if (!isNaN(parsed) && parsed >= 0) {
      setTargetWeight(parsed);
    }
  };

  const calculation = useMemo(() => {
    return calculatePlateLoad({
      targetWeight,
      barWeight: selectedBarbell.weight,
      unit,
    });
  }, [targetWeight, selectedBarbell, unit]);

  const handleApply = () => {
    onApplyWeight(calculation.totalLoadedWeight);
    onClose();
  };

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={onClose}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <DumbbellIcon size={22} color={getColor("primary")} />
            <Title>{t("plate.title")}</Title>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("common.close")} onPress={onClose} style={styles.closeButton}>
            <XIcon size={20} color={getColor("mutedForeground")} />
          </Pressable>
        </View>

        {/* Target Weight Display & Direct Input */}
        <View style={styles.targetWeightSection}>
          <Text style={styles.label}>TARGET LOAD</Text>
          <View style={styles.weightInputRow}>
            <RNTextInput
              style={styles.weightInput}
              value={inputStr}
              onChangeText={handleInputChange}
              keyboardType="decimal-pad"
              selectTextOnFocus
            />
            <Text style={styles.unitText}>{unit}</Text>
          </View>
        </View>

        {/* Quick Stepper Buttons */}
        <View style={styles.stepperContainer}>
          <View style={styles.stepperGroup}>
            {steppers.map((step) => (
              <Pressable
                key={`sub-${step}`}
                onPress={() => { handleAdjustWeight(-step); }}
                style={styles.stepButton}
              >
                <Text style={styles.stepText}>-{step}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.stepperGroup}>
            {steppers.map((step) => (
              <Pressable
                key={`add-${step}`}
                onPress={() => { handleAdjustWeight(step); }}
                style={[styles.stepButton, styles.stepButtonAdd]}
              >
                <Text style={[styles.stepText, styles.stepTextAdd]}>+{step}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Barbell Selector Tabs */}
        <View style={styles.barbellSection}>
          <Text style={styles.label}>BARBELL TYPE</Text>
          <View style={styles.barbellTabs}>
            {barbells.map((bar) => {
              const isSelected = bar.id === selectedBarbell.id;
              return (
                <Pressable
                  key={bar.id}
                  onPress={() => { handleBarbellChange(bar); }}
                  style={[
                    styles.barbellTab,
                    isSelected && styles.barbellTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.barbellTabText,
                      isSelected && styles.barbellTabTextActive,
                    ]}
                  >
                    {t(`plate.bar.${bar.id.startsWith("olympic") ? "olympic" : bar.id.startsWith("ez") ? "ezCurl" : "training"}`, { weight: bar.weight, unit })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Live Plate Visualization */}
        <PlateVisualizer
          barbell={selectedBarbell}
          platesPerSide={calculation.platesPerSide}
          targetWeight={calculation.targetWeight}
          totalLoadedWeight={calculation.totalLoadedWeight}
          remainder={calculation.remainder}
          unit={unit}
        />

        {/* Action Button */}
        <Button
          containerStyle={styles.applyButton}
          onPress={handleApply}
        >
          {t("plate.use", { weight: calculation.totalLoadedWeight, unit })}
        </Button>
      </ScrollView>
    </FullScreenModal>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  closeButton: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: getColor("muted"),
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: getColor("mutedForeground"),
    marginBottom: 8,
  },
  targetWeightSection: {
    alignItems: "center",
    marginBottom: 16,
  },
  weightInputRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  weightInput: {
    fontSize: 44,
    fontWeight: "800",
    color: getColor("foreground"),
    textAlign: "center",
    minWidth: 120,
    borderBottomWidth: 2,
    borderBottomColor: getColor("primary"),
    paddingBottom: 2,
  },
  unitText: {
    fontSize: 22,
    fontWeight: "600",
    color: getColor("mutedForeground"),
  },
  stepperContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 20,
  },
  stepperGroup: {
    flexDirection: "row",
    flex: 1,
    gap: 6,
  },
  stepButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: getColor("muted"),
    alignItems: "center",
    justifyContent: "center",
  },
  stepButtonAdd: {
    backgroundColor: getColor("muted"),
  },
  stepText: {
    fontSize: 14,
    fontWeight: "700",
    color: getColor("foreground"),
  },
  stepTextAdd: {
    color: getColor("primary"),
  },
  barbellSection: {
    marginBottom: 16,
  },
  barbellTabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  barbellTab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: getColor("muted"),
    borderWidth: 1,
    borderColor: "transparent",
  },
  barbellTabActive: {
    backgroundColor: getColor("primary"),
    borderColor: getColor("primary"),
  },
  barbellTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: getColor("foreground"),
  },
  barbellTabTextActive: {
    color: getColor("onAccent"),
  },
  applyButton: {
    marginTop: 12,
  },
});
