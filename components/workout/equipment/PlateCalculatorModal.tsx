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

import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  type BarbellSpec,
  type WeightUnit,
  STANDARD_BARBELLS_IMPERIAL,
  STANDARD_BARBELLS_METRIC,
  calculatePlateLoad,
  getDefaultBarbell,
} from "@/lib/workout/equipment";
import PlateVisualizer from "./PlateVisualizer";

type Props = {
  visible: boolean;
  onClose: () => void;
  initialWeight?: number;
  unit: WeightUnit;
  onApplyWeight: (weight: number) => void;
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
  const { t } = useTranslation();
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
    const parsed = parseFloat(text.replace(",", "."));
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

  const chipStyle = (active: boolean) => [
    styles.chip,
    { backgroundColor: active ? color("accent") : color("surface") },
  ];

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
              accessibilityLabel={t("common.close")}
              style={[styles.close, { backgroundColor: color("fill") }]}
            >
              <XIcon size={20} strokeWidth={2.25} color={color("text")} />
            </PressableScale>
            <Text variant="headline">{t("plate.title")}</Text>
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
                  accessibilityLabel={t("plate.title")}
                  style={[styles.heroInput, { color: color("text") }]}
                />
                <Text variant="title2" tone="textSecondary">
                  {unit}
                </Text>
              </View>
              <View style={styles.steps}>
                {[...steps].reverse().map((s) => (
                  <PressableScale
                    key={`-${s.toString()}`}
                    onPress={() => { adjust(-s); }}
                    style={chipStyle(false)}
                  >
                    <Text variant="subhead" numeric style={styles.chipText}>
                      −{s}
                    </Text>
                  </PressableScale>
                ))}
                {steps.map((s) => (
                  <PressableScale
                    key={`+${s.toString()}`}
                    onPress={() => { adjust(s); }}
                    style={chipStyle(false)}
                  >
                    <Text variant="subhead" numeric style={styles.chipText}>
                      +{s}
                    </Text>
                  </PressableScale>
                ))}
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.bars}
            >
              {barbells.map((b) => {
                const active = b.id === bar.id;
                return (
                  <PressableScale
                    key={b.id}
                    onPress={() => { chooseBar(b); }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={chipStyle(active)}
                  >
                    <Text
                      variant="subhead"
                      tone={active ? "onAccent" : "text"}
                      style={styles.chipText}
                    >
                      {t(`plate.bar.${barKind(b)}`, { weight: b.weight, unit })}
                    </Text>
                  </PressableScale>
                );
              })}
            </ScrollView>

            <Surface style={styles.visual}>
              <PlateVisualizer platesPerSide={calc.platesPerSide} />
              {calc.remainder > 0 ? (
                <Text variant="caption" tone="warning">
                  {t("plate.remainder", {
                    weight: calc.totalLoadedWeight,
                    unit,
                    remainder: calc.remainder,
                  })}
                </Text>
              ) : null}
            </Surface>

            <ListSection title={t("plate.perSide")}>
              {calc.platesPerSide.length === 0 ? (
                <ListRow title={t("plate.emptyBar")} chevron={false} />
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
                title={t("plate.bar.label")}
                value={`${bar.weight.toString()} ${unit}`}
                chevron={false}
              />
            </ListSection>
          </ScrollView>

          <ScreenFooter>
            <ScreenFooterButton onPress={apply}>
              {t("plate.use", { weight: calc.totalLoadedWeight, unit })}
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
    paddingBottom: space.xl,
    gap: space.xl,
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
    ...typeScale.display,
    fontSize: typeScale.display.fontSize,
    lineHeight: 72,
    minWidth: 96,
    textAlign: "center",
    padding: 0,
    fontVariant: ["tabular-nums"],
  },
  steps: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: space.sm,
  },
  bars: {
    gap: space.sm,
  },
  chip: {
    minHeight: 40,
    minWidth: minTouch,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontWeight: "600",
  },
  visual: {
    gap: space.md,
  },
});
