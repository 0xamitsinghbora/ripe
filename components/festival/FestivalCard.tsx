import { format } from "date-fns";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { useDayTargets, removeDayAdjustments } from "@/lib/db/repositories/dayTargetRepository";
import { useAnsweredFestivals, useKeptFestivals } from "@/lib/db/repositories/festivalRepository";
import { festivalCopy } from "@/lib/mealPlan/festivalCopy";
import {
  acceptFestivalOffer,
  declineFestivalOffer,
  festivalWeek,
} from "@/lib/mealPlan/festivalWeek";
import { useVisitTime } from "@/lib/progress/useProgress";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import type { FestivalWeek } from "@/lib/mealPlan/festivalWeek";

/** The festival week now. Changes with an answer, the targets and the festivals kept. */
export function useFestivalWeek(): FestivalWeek | null {
  const now = useVisitTime();
  const profile = useProfile();
  const dayTargets = useDayTargets();
  const kept = useKeptFestivals();
  const answered = useAnsweredFestivals();
  return festivalWeek(now, { profile, dayTargets, kept, answered });
}

/** DT-06: room for the festival, offered a few days ahead. Asked once, on Today and Food. */
export default function FestivalCard({ week }: { week: FestivalWeek }) {
  const copy = festivalCopy(week);
  const accept = () => {
    const id = acceptFestivalOffer(week);
    haptic.success();
    const label = week.days.length > 0 ? `Saved for ${format(week.days[0], "EEEE")}.` : "Saved for the festival.";
    Toast.show({
      text: label,
      variant: "success",
      action: {
        label: "Undo",
        onPress: () => {
          removeDayAdjustments(id);
        },
      },
    });
  };
  return (
    <Surface tint="carbs" padding="lg" style={styles.card}>
      <Text variant="overline">{copy.when}</Text>
      <Text variant="title2" accessibilityRole="header">
        {copy.title}
      </Text>
      <Text variant="subhead" weight="500" numeric>
        {copy.body}
      </Text>
      <View style={styles.buttons}>
        <Button size="sm" onPress={accept}>
          Sounds good
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onPress={() => {
            declineFestivalOffer(week);
          }}
        >
          No thanks
        </Button>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingTop: space.xs },
});
