import { useMemo, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { XIcon } from "lucide-react-native";

import Chip from "@/components/ui/Chip";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { haptic } from "@/lib/ui/haptics";
import { radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { parseLocaleFloat } from "@/shared/math";
import {
  type BarbellSpec,
  STANDARD_BARBELLS_IMPERIAL,
  STANDARD_BARBELLS_METRIC,
  calculatePlateLoad,
  getDefaultBarbell,
} from "@/lib/workout/equipment";
import PlateVisualizer from "./PlateVisualizer";
import type { WeightUnit } from "@/shared/domain";

type Props = {
  visible: boolean;
  onClose: () => void;
  initialWeight?: number;
  unit: WeightUnit;
  onApplyWeight: (weight: number) => void;
};

const BAR_KIND_LABELS: Record<ReturnType<typeof barKind>, string> = {
  olympic: "Olympic",
  training: "Training",
  ezCurl: "EZ-Curl",
};

const barKind = (bar: BarbellSpec) =>
  bar.id.startsWith("olympic") ? "olympic" : bar.id.startsWith("ez") ? "ezCurl" : "training";

/** Target load → plates per side for the chosen bar (Hevy-style sheet). */
export default function PlateCalculatorModal({
  visible,
  onClose,
  initialWeight,
  unit,
  onApplyWeight,
}: Props) {
  const { color } = useColors();
  const barbells = unit === "lbs" ? STANDARD_BARBELLS_IMPERIAL : STANDARD_BARBELLS_METRIC;
  const [bar, setBar] = useState<BarbellSpec>(() => getDefaultBarbell(unit));
  const [target, setTarget] = useState<number>(() =>
    initialWeight && initialWeight >= bar.weight ? initialWeight : bar.weight,
  );
  const [input, setInput] = useState(String(target));
  const steps = unit === "lbs" ? [5, 10, 20] : [2.5, 5, 10];

  const setWeight = (w: number) => {
    setTarget(w);
    setInput(String(w));
  };

  const adjust = (delta: number) => {
    haptic.selection();
    setWeight(Math.max(bar.weight, Math.round((target + delta) * 100) / 100));
  };

  const chooseBar = (b: BarbellSpec) => {
    if (b.id !== bar.id) haptic.selection();
    setBar(b);
    if (target < b.weight) setWeight(b.weight);
  };

  const onChangeInput = (text: string) => {
    setInput(text);
    const parsed = parseLocaleFloat(text);
    if (!Number.isNaN(parsed) && parsed >= 0) setTarget(parsed);
  };

  const calc = useMemo(
    () => calculatePlateLoad({ targetWeight: target, barWeight: bar.weight, unit }),
    [target, bar, unit],
  );

  const apply = () => {
    onApplyWeight(calc.totalLoadedWeight);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      animationType="slide"
      presentationStyle="pageSheet"
      statusBarTranslucent
      navigationBarTranslucent
    >
      <SafeAreaProvider>
        <SafeAreaView edges={["top"]} style={[styles.screen, { backgroundColor: color("bg") }]}>
          <View style={styles.header}>
            <PressableScale
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={[styles.close, { backgroundColor: color("fill") }]}
            >
              <XIcon size={20} strokeWidth={2.25} color={color("text")} />
            </PressableScale>
            <Text variant="headline">Plate calculator</Text>
            <View style={styles.close} />
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.hero}>
              <View style={styles.heroRow}>
                <RNTextInput
                  value={input}
                  onChangeText={onChangeInput}
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  accessibilityLabel="Plate calculator"
                  style={[styles.heroInput, { color: color("text") }]}
                />
                <Text variant="title2" tone="textSecondary">
                  {unit}
                </Text>
              </View>
              <View style={styles.steps}>
                {[...steps].reverse().map((s) => (
                  <Chip
                    key={`-${s.toString()}`}
                    label={`−${s}`}
                    unselectedTone="surface"
                    accessibilityRole="button"
                    onPress={() => { adjust(-s); }}
                  />
                ))}
                {steps.map((s) => (
                  <Chip
                    key={`+${s.toString()}`}
                    label={`+${s}`}
                    unselectedTone="surface"
                    accessibilityRole="button"
                    onPress={() => { adjust(s); }}
                  />
                ))}
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.bars}
            >
              {barbells.map((b) => (
                <Chip
                  key={b.id}
                  label={`${b.weight} ${unit} ${BAR_KIND_LABELS[barKind(b)]}`}
                  selected={b.id === bar.id}
                  selectedTone="accent"
                  unselectedTone="surface"
                  accessibilityRole="radio"
                  onPress={() => { chooseBar(b); }}
                />
              ))}
            </ScrollView>

            <Surface style={styles.visual}>
              <PlateVisualizer platesPerSide={calc.platesPerSide} />
              {calc.remainder > 0 ? (
                <Text variant="caption" tone="warning">
                  {`Note: Loaded to ${calc.totalLoadedWeight} ${unit} (+${calc.remainder} ${unit} remainder)`}
                </Text>
              ) : null}
            </Surface>

            <ListSection title="Per side">
              {calc.platesPerSide.length === 0 ? (
                <ListRow title="Empty bar" chevron={false} />
              ) : (
                calc.platesPerSide.map((p) => (
                  <ListRow
                    key={p.weight}
                    title={`${p.weight.toString()} ${unit}`}
                    value={`× ${p.count.toString()}`}
                    chevron={false}
                  />
                ))
              )}
              <ListRow
                title="Bar"
                value={`${bar.weight.toString()} ${unit}`}
                chevron={false}
              />
            </ListSection>
          </ScrollView>

          <ScreenFooter>
            <ScreenFooterButton onPress={apply}>
              {`Use ${calc.totalLoadedWeight} ${unit}`}
            </ScreenFooterButton>
          </ScreenFooter>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: space.lg,
    paddingBottom: space["2xl"],
    gap: space["2xl"],
  },
  hero: {
    alignItems: "center",
    gap: space.lg,
    paddingTop: space.lg,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.sm,
  },
  heroInput: {
    fontFamily: fontFamilyFor("display", 700),
    fontSize: typeScale.display.fontSize,
    lineHeight: 72,
    letterSpacing: typeScale.display.letterSpacing,
    minWidth: 96,
    textAlign: "center",
    padding: 0,
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  steps: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignSelf: "center",
    // Three to a row: less above, more below.
    maxWidth: 220,
    gap: space.sm,
  },
  bars: {
    gap: space.sm,
  },
  visual: {
    gap: space.md,
  },
});
