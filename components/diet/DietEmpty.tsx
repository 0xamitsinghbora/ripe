import { StyleSheet, View } from "react-native";
import Button from "../ui/Button";
import ListRow from "../ui/ListRow";
import ListSection from "../ui/ListSection";
import Text from "../ui/Text";
import { space } from "@/lib/ui/tokens";
import { useTranslation } from "@/lib/i18n";

type Props = {
  calories: number;
  diet: string;
  allergies: string;
  budget: string;
  onGenerate: () => void;
};

/** No plan yet: what the plan will be based on, and one clear CTA. */
export default function DietEmpty({ calories, diet, allergies, budget, onGenerate }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <Text variant="title2">{t("dietPlan.personalized")}</Text>
        <Text variant="body" tone="textSecondary">
          {t("dietPlan.personalizedMsg")}
        </Text>
      </View>

      <ListSection title={t("dietPlan.basedOnProfile")}>
        <ListRow title={t("dietPlan.dailyCalories")} value={`${calories.toLocaleString()} kcal`} />
        <ListRow title={t("diet.title")} value={diet} />
        <ListRow title={t("dietPlan.allergies")} value={allergies} />
        <ListRow title={t("dietPlan.budget")} value={budget} />
      </ListSection>

      <Button onPress={onGenerate}>{t("dietPlan.generate")}</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.xl,
  },
  hero: {
    gap: space.sm,
    paddingHorizontal: space.xs,
  },
});
