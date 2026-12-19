import ChoiceList from "@/components/onboarding/ChoiceList";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import Choice from "@/components/ui/Choice";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Switch from "@/components/ui/Switch";
import { BREAKFAST_HOURS, canSkipBreakfast, type MealPattern } from "@/lib/mealPlan/planSetup";
import { useProfile } from "@/lib/db/hooks";
import { maternityOf } from "@/shared/domain";
import type { PlanSetup } from "@/lib/mealPlan/usePlanSetup";
import SetupGroup from "@/components/plans/SetupGroup";
import { PATTERN_LABELS } from "./setupLabels";

const PATTERNS: { key: MealPattern; detail: string }[] = [
  { key: "3", detail: "Breakfast, lunch and dinner" },
  { key: "4", detail: "Plus an evening snack" },
  { key: "5", detail: "Two snacks between meals" },
  { key: "fasting", detail: "Sehri before dawn, iftar at sunset" },
];
const SKIP = "Skip";
const hourLabel = (hour: number) => `${hour} AM`;

/** FD-02: how many meals, and when the first one is. */
export default function SetupMeals({ setup }: { setup: PlanSetup }) {
  const { answers, change, idealMeals, breakfastHour } = setup;
  // Pregnant or breastfeeding: no day gives up calories for another.
  const canBank = !maternityOf(useProfile().data);
  const canSkip = canSkipBreakfast(answers.pattern);
  const isSkipped = canSkip && answers.breakfast === "skip";

  return (
    <OnboardingStep title="How do you like to eat?" description="We plan around your day.">
      <ChoiceList>
        {PATTERNS.map(({ key, detail }) => (
          <Choice
            key={key}
            title={PATTERN_LABELS[key]}
            subtitle={key === String(idealMeals) ? `${detail} · our pick` : detail}
            selected={answers.pattern === key}
            onPress={() => {
              change({ pattern: key });
            }}
          />
        ))}
      </ChoiceList>
      {answers.pattern === "fasting" ? null : (
        <SetupGroup
          label="Breakfast around"
          hint={isSkipped ? "Your plan starts with lunch, and the breakfast reminder is off." : undefined}
        >
          <SegmentedControl
            // Its segments are measured once, so a new set of options starts afresh.
            key={canSkip ? "with-skip" : "times"}
            size="md"
            options={[...BREAKFAST_HOURS.map(hourLabel), ...(canSkip ? [SKIP] : [])]}
            selectedOption={isSkipped ? SKIP : hourLabel(breakfastHour)}
            onChange={(option) => {
              change({ breakfast: option === SKIP ? "skip" : Number.parseInt(option, 10) });
            }}
          />
        </SetupGroup>
      )}
      {canBank ? (
        <SetupGroup label="Weekends">
          <ListSection>
            <ListRow
              title="Save room for Saturday"
              subtitle="Up to 150 kcal less Monday to Friday, saved for Saturday."
              trailing={
                <Switch
                  value={answers.weekendBanking}
                  accessibilityLabel="Save room for Saturday"
                  onValueChange={(on) => {
                    change({ weekendBanking: on });
                  }}
                />
              }
            />
          </ListSection>
        </SetupGroup>
      ) : null}
    </OnboardingStep>
  );
}
