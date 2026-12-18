import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { birthDateForMonth, isAdult } from "@/lib/body/birthYear";
import { space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";
import OnboardingOptionGrid from "../../OnboardingOptionGrid";
import OnboardingStep from "../../OnboardingStep";

const MONTHS = Array.from({ length: 12 }, (_, i) => i);

/**
 * Only for the year that makes someone 18 this year: their birth month, and
 * in this month whether the birthday has come, so no one under 18 gets in.
 * Everyone else never sees it.
 */
export default function OnboardingBirthMonth() {
  const { data, setData } = useOnboardingContext();
  const [now] = useState(() => new Date());
  const year = new Date(data.birthDate).getFullYear();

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

  const monthOptions = MONTHS.map((m) => {
    const ts = new Date(2000, m, 1).getTime();
    return {
      key: String(m),
      title: formatLocalDate(ts, { month: "short" }),
      accessibilityLabel: formatLocalDate(ts, { month: "long" }),
    };
  });

  return (
    <OnboardingStep
      eyebrow="Age check"
      title="Which month were you born?"
      highlight="month"
      highlightTone="accent"
      description="Ripe is for adults, so we check this for people who turn 18 this year."
      inputLow
    >
      <View style={styles.container}>
        <OnboardingOptionGrid
          columns={3}
          options={monthOptions}
          selectedKey={String(month)}
          onSelect={(key) => {
            const index = parseInt(key, 10);
            if (!Number.isFinite(index)) return;
            setMonth(index);
            setHadBirthday(undefined);
          }}
        />
        {isThisMonth ? (
          <View style={styles.question}>
            <Text variant="headline" style={styles.note}>
              Had your birthday yet this month?
            </Text>
            <OnboardingOptionGrid
              columns={2}
              options={[
                { key: "yes", title: "Yes" },
                { key: "no", title: "Not yet" },
              ]}
              selectedKey={hadBirthday === undefined ? undefined : hadBirthday ? "yes" : "no"}
              onSelect={(key) => {
                setHadBirthday(key === "yes");
              }}
            />
          </View>
        ) : null}
        <Text
          variant="subhead"
          tone="textSecondary"
          style={[styles.note, !tooYoung && styles.hidden]}
          accessibilityElementsHidden={!tooYoung}
          accessibilityLiveRegion="polite"
        >
          Ripe is for adults, 18 and over. Come back after your 18th birthday.
        </Text>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.lg,
  },
  question: {
    gap: space.sm,
  },
  note: {
    textAlign: "center",
  },
  hidden: {
    opacity: 0,
  },
});
