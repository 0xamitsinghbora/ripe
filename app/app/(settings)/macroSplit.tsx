import { type Href, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { MinusIcon, PlusIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { setMacroSplit } from "@/lib/db/repositories/profileRepository";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { useTranslation } from "@/lib/i18n";
import {
  applyMacroSplit,
  clampSplit,
  type MacroSplit,
  splitOf,
  SPLIT_LIMITS,
} from "@/lib/nutrition/macroSplit";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const STEP = 5;

const PRESETS: { key: string; split: MacroSplit }[] = [
  { key: "balanced", split: { protein: 30, fat: 30 } },
  { key: "highProtein", split: { protein: 40, fat: 25 } },
  { key: "lowCarb", split: { protein: 35, fat: 40 } },
  { key: "highCarb", split: { protein: 25, fat: 20 } },
];

/**
 * Divides the plan's calories between protein, fat and carbs the user's way.
 * Calories stay the plan's own; the split is kept through automatic updates.
 */
export default function MacroSplitScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const { scrollY, onScroll } = useScrollY();
  const profile = useProfile();
  const [split, setSplit] = useState<MacroSplit>(() => profile.macroSplit ?? splitOf(profile.targets));

  const targets = applyMacroSplit(profile.targets, split);
  const carbs = 100 - split.protein - split.fat;

  const change = (macro: keyof MacroSplit, by: number) => {
    haptic.selection();
    setSplit((prev) => clampSplit({ ...prev, [macro]: prev[macro] + by }));
  };

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/app" as Href);
  };

  const save = () => {
    setMacroSplit(split);
    haptic.success();
    Toast.show({ text: t("macroSplit.saved"), variant: "success" });
    close();
  };

  const reset = () => {
    setMacroSplit(undefined);
    haptic.success();
    Toast.show({ text: t("macroSplit.resetDone"), variant: "success" });
    close();
  };

  const rows: { macro: keyof MacroSplit | "carbs"; percent: number; grams: number; tint: string }[] = [
    { macro: "protein", percent: split.protein, grams: targets.protein, tint: color("protein") },
    { macro: "fat", percent: split.fat, grams: targets.fat, tint: color("fat") },
    { macro: "carbs", percent: carbs, grams: targets.carbs, tint: color("carbs") },
  ];

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={t("macroSplit.title")} />
      </ScreenHeader>

      <ScreenMainScrollView scrollViewProps={{ onScroll }} safeAreaProps={{ edges: ["left", "right"] }}>
        <ScreenMainTitle title={t("macroSplit.title")} description={t("macroSplit.description")} />

        <View style={styles.sections}>
          <Surface style={styles.calories}>
            <Text variant="caption" tone="textSecondary">
              {t("macroSplit.dailyCalories").toUpperCase()}
            </Text>
            <Text variant="title1" numeric>
              {targets.calories} kcal
            </Text>
            <Text variant="caption" tone="textTertiary">
              {t("macroSplit.caloriesNote")}
            </Text>
          </Surface>

          <View style={[styles.bar, { backgroundColor: color("fill") }]}>
            {rows.map((row) => (
              <View key={row.macro} style={{ flex: Math.max(row.percent, 0.0001), backgroundColor: row.tint }} />
            ))}
          </View>

          <Surface padding="none">
            {rows.map((row, i) => (
              <View
                key={row.macro}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color("border") }]}
              >
                <View style={[styles.dot, { backgroundColor: row.tint }]} />
                <View style={styles.flex}>
                  <Text variant="headline">{t(`nutrition.${row.macro}`)}</Text>
                  <Text variant="caption" tone="textSecondary" numeric>
                    {row.grams} g
                  </Text>
                </View>
                {row.macro === "carbs" ? (
                  <Text variant="headline" numeric style={styles.percent}>
                    {row.percent}%
                  </Text>
                ) : (
                  <View style={styles.stepper}>
                    <StepButton
                      icon="minus"
                      label={t("macroSplit.less", { macro: t(`nutrition.${row.macro}`) })}
                      disabled={row.percent <= SPLIT_LIMITS[row.macro].min}
                      onPress={() => {
                        change(row.macro as keyof MacroSplit, -STEP);
                      }}
                    />
                    <Text variant="headline" numeric style={styles.percent}>
                      {row.percent}%
                    </Text>
                    <StepButton
                      icon="plus"
                      label={t("macroSplit.more", { macro: t(`nutrition.${row.macro}`) })}
                      disabled={row.percent >= SPLIT_LIMITS[row.macro].max || carbs <= SPLIT_LIMITS.carbsMin}
                      onPress={() => {
                        change(row.macro as keyof MacroSplit, STEP);
                      }}
                    />
                  </View>
                )}
              </View>
            ))}
          </Surface>

          <View style={styles.presets}>
            {PRESETS.map((preset) => {
              const isOn = preset.split.protein === split.protein && preset.split.fat === split.fat;
              return (
                <Button
                  key={preset.key}
                  size="sm"
                  variant={isOn ? "primary" : "secondary"}
                  onPress={() => {
                    haptic.selection();
                    setSplit(preset.split);
                  }}
                >
                  {t(`macroSplit.preset.${preset.key}`)}
                </Button>
              );
            })}
          </View>

          {profile.macroSplit ? (
            <Button variant="ghost" onPress={reset}>
              {t("macroSplit.reset")}
            </Button>
          ) : null}
        </View>
      </ScreenMainScrollView>

      <ScreenFooter>
        <ScreenFooterButton onPress={save}>{t("common.save")}</ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

function StepButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: "plus" | "minus";
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { color } = useColors();
  const Icon = icon === "plus" ? PlusIcon : MinusIcon;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      hitSlop={4}
      style={[styles.step, { backgroundColor: color("fill"), opacity: disabled ? 0.4 : 1 }]}
    >
      <Icon size={16} strokeWidth={2.25} color={color("text")} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: space.lg,
  },
  calories: {
    gap: space.xs,
  },
  bar: {
    flexDirection: "row",
    height: 10,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
  },
  flex: {
    flex: 1,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  step: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  percent: {
    minWidth: 44,
    textAlign: "center",
  },
  presets: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
});
