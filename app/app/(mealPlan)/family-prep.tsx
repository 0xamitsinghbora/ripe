import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { UsersRoundIcon } from "lucide-react-native";

import FamilyPrepMeals from "@/components/family/FamilyPrepMeals";
import FamilyShoppingCard from "@/components/family/FamilyShoppingCard";
import EmptyState from "@/components/ui/EmptyState";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { peopleCooking, prepDays } from "@/lib/family/familyPrepView";
import { useFamily } from "@/lib/family/familySync";
import { useFamilyPrep } from "@/lib/family/useFamilyPrep";
import { space } from "@/lib/ui/tokens";
import { dayRollover } from "@/shared/domain";
import { dayOf } from "@/shared/math";

/** NF-02: one prep list for everyone's planned meals, and one shopping list. */
export default function FamilyPrepScreen() {
  const router = useRouter();
  const family = useFamily();
  const profile = useProfile();
  const rollover = dayRollover(profile.data);
  const todayMs = dayOf(Date.now(), rollover);
  const days = useMemo(() => prepDays(new Date(todayMs)), [todayMs]);
  const [dayLabel, setDayLabel] = useState(days[0].label);
  const day = days.find((d) => d.label === dayLabel) ?? days[0];
  const { state, reload } = useFamilyPrep(day.key, family !== null);

  if (!family) {
    return (
      <ScreenMain edges={[]}>
        <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
          <EmptyState
            icon={UsersRoundIcon}
            title="Link your family first"
            message="Once your family is linked, everyone's planned meals come together here."
            actionLabel="Set up family"
            onAction={() => {
              router.replace("/app/(settings)/family");
            }}
          />
        </ScreenMainScrollView>
      </ScreenMain>
    );
  }

  const people = state.status === "ready" ? peopleCooking(state.meals) : [];

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <SegmentedControl
            options={days.map((d) => d.label)}
            selectedOption={day.label}
            onChange={setDayLabel}
          />
          {people.length > 0 ? (
            <Text tone="textSecondary" accessibilityLiveRegion="polite">
              {`For ${people.length} ${people.length === 1 ? "person" : "people"}: ${people.join(", ")}`}
            </Text>
          ) : null}
          <FamilyPrepMeals state={state} onRetry={reload} />
          <FamilyShoppingCard days={days} />
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: {
    paddingTop: space.lg,
    paddingBottom: space["2xl"],
    gap: space.lg,
  },
});
