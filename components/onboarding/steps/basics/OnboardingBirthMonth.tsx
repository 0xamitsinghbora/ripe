import Button from "@/components/ui/Button";
import Text from "@/components/ui/Text";
import WheelPicker from "@/components/ui/WheelPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { birthDateForMonth, isAdult } from "@/lib/body/birthYear";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import OnboardingStep from "../../OnboardingStep";

const MONTHS = Array.from({ length: 12 }, (_, i) => i);

/**
 * Only for the year that makes someone 18 this year: their birth month, and
 * in this month whether the birthday has come, so no one under 18 gets in
 * (ISS-034). Everyone else never sees it.
 */
export default function OnboardingBirthMonth() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const [now] = useState(() => new Date());
  const year = new Date(data.birthDate).getFullYear();
  const label = (month: number) => formatLocalDate(new Date(2000, month, 1).getTime(), { month: "long" });
  const labels = MONTHS.map(label);

  // Back on this step: what was answered before. First time: January.
  const saved = new Date(data.birthDate);
  const answered = saved.getMonth() !== 11 || saved.getDate() !== 31;
  const [month, setMonth] = useState(answered ? saved.getMonth() : 0);
  const [hadBirthday, setHadBirthday] = useState<boolean | undefined>(
    answered && saved.getMonth() === now.getMonth() ? isAdult(data.birthDate, now) : undefined,
  );

  useEffect(() => {
    setData((prev) => ({ ...prev, birthDate: birthDateForMonth(year, month, hadBirthday, now) }));
  }, [year, month, hadBirthday, now, setData]);

  const isThisMonth = month === now.getMonth();
  const tooYoung = month > now.getMonth() || (isThisMonth && hadBirthday === false);

  return (
    <OnboardingStep title={t("onboarding.birthMonth.title")} description={t("onboarding.birthMonth.description")}>
      <View style={styles.container}>
        <WheelPicker
          data={labels}
          initialValue={label(month)}
          // Three rows leave room for the birthday question and the note on a 720x1280 phone.
          visibleRows={3}
          accessibilityLabel={t("onboarding.birthMonth.title")}
          onValueChange={(value) => {
            const index = labels.indexOf(value);
            if (index === -1) return;
            setMonth(index);
            setHadBirthday(undefined);
          }}
        />
        {/* Two short buttons, not big cards: with cards the wheel spilled over the text on a 720x1280 phone. */}
        {isThisMonth ? (
          <View style={styles.question}>
            <Text variant="headline" style={styles.note}>
              {t("onboarding.birthMonth.birthdayQuestion")}
            </Text>
            <View style={styles.answers} accessibilityRole="radiogroup">
              {([true, false] as const).map((answer) => (
                <Button
                  key={String(answer)}
                  style={styles.answer}
                  variant={hadBirthday === answer ? "primary" : "outline"}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: hadBirthday === answer }}
                  onPress={() => {
                    setHadBirthday(answer);
                  }}
                >
                  {t(answer ? "onboarding.birthMonth.hadBirthday" : "onboarding.birthMonth.notYet")}
                </Button>
              ))}
            </View>
          </View>
        ) : null}
        {tooYoung ? (
          <Text variant="subhead" tone="textSecondary" style={styles.note} accessibilityLiveRegion="polite">
            {t("onboarding.birthMonth.tooYoung")}
          </Text>
        ) : null}
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    gap: space.lg,
  },
  note: {
    textAlign: "center",
  },
  question: {
    gap: space.sm,
  },
  answers: {
    flexDirection: "row",
    gap: space.sm,
  },
  answer: {
    flex: 1,
  },
});
