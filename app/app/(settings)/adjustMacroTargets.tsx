import CalorieIcon from "@/components/icons/macros/CalorieIcon";
import CarbIcon from "@/components/icons/macros/CarbIcon";
import FatIcon from "@/components/icons/macros/FatIcon";
import ProteinIcon from "@/components/icons/macros/ProteinIcon";
import CircularProgress from "@/components/ui/CircularProgress";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
} from "@/components/ui/screen/ScreenMain";
import TextInput from "@/components/ui/TextInput";
import { useProfile } from "@/lib/db/hooks";
import { setTargets as saveTargets } from "@/lib/db/repositories/profileRepository";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import getColor from "@/lib/ui/getColor";
import macrosToKcal from "@/lib/utils/macrosToKcal";
import { useRouter } from "expo-router";
import { LucideProps } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  cancelAnimation,
  SharedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

type Macro = {
  name: string;
  color: string;
  Icon: React.ComponentType<LucideProps>;
  value: number | undefined;
  setValue: React.Dispatch<React.SetStateAction<number | undefined>>;
  ratio: SharedValue<number>;
};

export default function AdjustMacroTargetsScreen() {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const targets = useProfile().targets;

  const router = useRouter();
  const { scrollY, onScroll } = useScrollY();

  const [calories, setCalories] = useState<number | undefined>(
    targets.calories
  );
  const [carbs, setCarbs] = useState<number | undefined>(targets.carbs);
  const [protein, setProtein] = useState<number | undefined>(targets.protein);
  const [fat, setFat] = useState<number | undefined>(targets.fat);

  const macrosCalories = macrosToKcal({ carbs, protein, fat });

  const caloriesRatio = useSharedValue(0);
  const carbsRatio = useSharedValue(0);
  const proteinRatio = useSharedValue(0);
  const fatRatio = useSharedValue(0);

  const macros: Macro[] = [
    {
      name: t("nutrition.calories"),
      color: getColor("calorie"),
      Icon: CalorieIcon,
      value: calories,
      setValue: setCalories,
      ratio: caloriesRatio,
    },
    {
      name: t("nutrition.carbs"),
      color: getColor("carb"),
      Icon: CarbIcon,
      value: carbs,
      setValue: setCarbs,
      ratio: carbsRatio,
    },
    {
      name: t("nutrition.protein"),
      color: getColor("protein"),
      Icon: ProteinIcon,
      value: protein,
      setValue: setProtein,
      ratio: proteinRatio,
    },
    {
      name: t("nutrition.fat"),
      color: getColor("fat"),
      Icon: FatIcon,
      value: fat,
      setValue: setFat,
      ratio: fatRatio,
    },
  ];

  const handleDone = () => {
    saveTargets({
      calories: calories ?? 0,
      carbs: carbs ?? 0,
      protein: protein ?? 0,
      fat: fat ?? 0,
    });
    router.dismissTo("/app");
  };

  useEffect(() => {
    const calcRatio = (macros: Parameters<typeof macrosToKcal>[number]) => {
      "worklet";
      const calories = macrosToKcal(macros);
      const ratio = macrosCalories ? calories / macrosCalories : 0;
      return ratio;
    };

    const nextCaloriesRatio = Math.min(
      1,
      macrosCalories ? (calories ?? 0) / macrosCalories : 0
    );

    const duration = 1000;

    caloriesRatio.value = withTiming(nextCaloriesRatio, { duration });
    carbsRatio.value = withTiming(calcRatio({ carbs }), { duration });
    proteinRatio.value = withTiming(calcRatio({ protein }), { duration });
    fatRatio.value = withTiming(calcRatio({ fat }), { duration });

    return () => {
      cancelAnimation(carbsRatio);
      cancelAnimation(proteinRatio);
      cancelAnimation(fatRatio);
    };
  }, [
    calories,
    caloriesRatio,
    carbs,
    carbsRatio,
    fat,
    fatRatio,
    macrosCalories,
    protein,
    proteinRatio,
  ]);

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle title={t("macroTargets.title")} />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <View style={styles.container}>
          {macros.map((macro, index) => (
            <View
              key={`macro-input-${macro.name}-${index}`}
              style={styles.macroRow}
            >
              <View style={styles.macroCardProgressContainer}>
                <CircularProgress
                  progress={macro.ratio}
                  color={macro.color}
                  strokeWidth={3}
                />
                <View style={styles.caloriesIconContainer}>
                  <macro.Icon size={16} strokeWidth={2.25} />
                </View>
              </View>
              <TextInput
                label={macro.name}
                value={String(macro.value ?? "")}
                inputMode="numeric"
                onChangeText={(text) => {
                  const numberText = text.replace(/[^0-9]/g, "");
                  macro.setValue(
                    numberText === "" ? undefined : Number(numberText)
                  );
                }}
                maxLength={5}
                containerStyle={{ flex: 1, alignItems: "stretch" }}
              />
            </View>
          ))}
        </View>
      </ScreenMainScrollView>

      <ScreenFooter style={styles.footer}>
        <ScreenFooterButton
          variant="outline"
          style={{ flex: 0 }}
          onPress={() => {
            router.navigate("/app/(settings)/generateMacroTargets");
          }}
        >
          {t("macroTargets.generate")}
        </ScreenFooterButton>
        <ScreenFooterButton style={{ flex: 0 }} onPress={handleDone}>
          {t("common.done")}
        </ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    gap: 16,
  },
  macroRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
  },
  macroCardProgressContainer: {
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  caloriesIconContainer: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: getColor("muted"),
  },
  footer: {
    flexDirection: "column",
  },
});
