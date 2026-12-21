import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";
import AppliancePicker from "@/components/mealPlan/AppliancePicker";
import CookingPicker from "@/components/mealPlan/CookingPicker";
import PantryPicker from "@/components/mealPlan/PantryPicker";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { useProfile } from "@/lib/db/hooks";
import type { PlanSetup } from "@/lib/mealPlan/usePlanSetup";
import SetupGroup from "@/components/plans/SetupGroup";

/** FD-04: the time, tools and people there are to cook with. */
export default function SetupKitchen({ setup }: { setup: PlanSetup }) {
  const router = useRouter();
  const { answers, change } = setup;
  const { data } = useProfile();
  const partner = data?.household?.enabled ? data.household.partner : undefined;

  return (
    <OnboardingStep title="Your kitchen" description="Recipes fit your cooking time, appliances, and pantry.">
      <CookingPicker
        value={answers}
        hasFridge={answers.appliances.includes("fridge")}
        onChange={({ cookingMinutes, mealCooks, leftovers }) => {
          change({ cookingMinutes, mealCooks, leftovers });
        }}
      />
      <SetupGroup label="You have">
        <AppliancePicker
          value={answers.appliances}
          onChange={(appliances) => {
            change({ appliances });
          }}
        />
      </SetupGroup>
      <SetupGroup label="Cooking for">
        <ListSection>
          <ListRow
            title={partner ? `You and ${partner.name}` : "Just you"}
            subtitle={partner ? "One meal cooked for both." : "Link someone to cook one meal for both."}
            onPress={() => {
              router.push("/app/(settings)/household");
            }}
          />
        </ListSection>
      </SetupGroup>
      <SetupGroup label="Already in your kitchen">
        <PantryPicker
          value={answers.pantry}
          onChange={(pantry) => {
            change({ pantry });
          }}
        />
      </SetupGroup>
      <NoteField onApply={setup.applyNote} />
    </OnboardingStep>
  );
}

/** A note in the user's own words, turned into the answers above. */
function NoteField({ onApply }: { onApply: PlanSetup["applyNote"] }) {
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const [isReading, setIsReading] = useState(false);
  const apply = async () => {
    setIsReading(true);
    setStatus(await onApply(note.trim()));
    setIsReading(false);
  };
  return (
    <SetupGroup label="Anything else?">
      <TextInput
        value={note}
        onChangeText={setNote}
        accessibilityLabel="Anything else we should know"
        placeholder="No onion on Tuesdays, only a kettle"
        containerStyle={styles.field}
      />
      {note.trim() ? (
        <Button size="sm" variant="secondary" disabled={isReading} style={styles.apply} onPress={() => void apply()}>
          {isReading ? "Reading…" : "Use this note"}
        </Button>
      ) : null}
      {status ? (
        <Text variant="caption" tone="textSecondary" accessibilityLiveRegion="polite">
          {status}
        </Text>
      ) : null}
    </SetupGroup>
  );
}

const styles = StyleSheet.create({ field: { width: "100%" }, apply: { alignSelf: "flex-start" } });
