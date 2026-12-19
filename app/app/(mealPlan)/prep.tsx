import { useRouter } from "expo-router";
import { ListChecksIcon } from "lucide-react-native";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import EmptyMealPlan from "@/components/mealPlan/EmptyMealPlan";
import { WEEKDAY_NAMES } from "@/components/mealPlan/planOptions";
import BatchPrep from "@/components/mealPlan/prep/BatchPrep";
import PrepEvening from "@/components/mealPlan/prep/PrepEvening";
import EmptyState from "@/components/ui/EmptyState";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { useMealPlan } from "@/lib/db/hooks";
import { weekPrep } from "@/lib/mealPlan/prep";
import useBatchPrep from "@/lib/mealPlan/useBatchPrep";
import usePrepTicks from "@/lib/mealPlan/usePrepTicks";
import safeGoBack from "@/lib/ui/safeGoBack";
import { gutter, space } from "@/lib/ui/tokens";
import type { DietPlan } from "@/shared/plans";

/** FD-13: tonight's soaking and setting first, then the Sunday session, then the other evenings. */
export default function PrepScreen() {
  const plan = useMealPlan();
  return <ScreenMain edges={[]}>{plan ? <Prep plan={plan} /> : <EmptyMealPlan icon={ListChecksIcon} />}</ScreenMain>;
}

function Prep({ plan }: { plan: DietPlan }) {
  const router = useRouter();
  const evenings = useMemo(() => weekPrep(plan, new Date()), [plan]);
  const batch = useBatchPrep(plan);
  const ticks = usePrepTicks();
  const today = new Date().getDay();
  const tonight = evenings.find((evening) => evening.date.getDay() === today);

  if (evenings.length === 0 && !batch.canBuild) {
    return (
      <View style={styles.empty}>
        <EmptyState
          icon={ListChecksIcon}
          title="Nothing to prep"
          message="Nothing this week needs soaking, setting or cooking ahead."
          actionLabel="Back to your meals"
          onAction={() => {
            safeGoBack(router, "/app/(tabs)/diet");
          }}
        />
      </View>
    );
  }
  return (
    <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"], style: styles.content }}>
      {tonight ? <PrepEvening title="Tonight" evening={tonight} ticks={ticks} /> : null}
      {batch.canBuild ? <BatchPrep batch={batch} ticks={ticks} /> : null}
      {evenings
        .filter((evening) => evening !== tonight)
        .map((evening) => (
          <PrepEvening
            key={evening.date.toISOString()}
            title={`${WEEKDAY_NAMES[evening.date.getDay()]} evening`}
            evening={evening}
            ticks={ticks}
          />
        ))}
    </ScreenMainScrollView>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, justifyContent: "center", paddingHorizontal: gutter },
  content: { paddingTop: space.sm, gap: space["2xl"] },
});
