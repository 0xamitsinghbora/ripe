import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";
import CharacterAvatar from "@/components/body/CharacterAvatar";
import MomentScreen from "@/components/moments/MomentScreen";
import Choice from "@/components/ui/Choice";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { bodyPictures } from "@/lib/body/goalPicture";
import { useAllMeals, useProfile } from "@/lib/db/hooks";
import { fillMissedDays } from "@/lib/home/applyComingBack";
import { missedDays, usualMeals } from "@/lib/home/comingBack";
import { skippedDaySet } from "@/lib/plans/pauseActions";
import { getStreak } from "@/lib/progress/streaks";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { dayRollover } from "@/shared/domain";

/** DT-04: welcomes you back after three or more days away, and fills the gap if you want it filled. */
export default function ComingBackScreen() {
  const router = useRouter();
  const { data } = useProfile();
  const meals = useAllMeals();
  const [now] = useState(() => Date.now());
  const rollover = dayRollover(data);
  const missed = missedDays(meals, now, rollover);
  const hasUsual = usualMeals(meals, now).length > 0;
  const [picked, setPicked] = useState<"usual" | "empty">();
  const choice = hasUsual ? (picked ?? "usual") : "empty";
  // The days away are about to be passed over, so the streak is what it was.
  const streak = getStreak(meals, now, rollover, new Set([...skippedDaySet(now), ...missed])).current;
  const away = missed.length === 1 ? "1 day" : `${missed.length} days`;

  const start = () => {
    const added = fillMissedDays(choice, now);
    haptic.success();
    router.back();
    if (added > 0) {
      Toast.show({
        text: `${added} usual ${added === 1 ? "meal" : "meals"} added to the days you were away`,
        variant: "success",
      });
    }
  };

  return (
    <MomentScreen
      top={space["4xl"]}
      picture={data ? <CharacterAvatar source={bodyPictures(data).now} size={72} /> : null}
      title="Good to see you again"
      lead={
        streak > 0
          ? `You were away ${away}. Nothing is lost: your streak is paused at ${streak}.`
          : `You were away ${away}. Nothing is lost: your plan is right where you left it.`
      }
      footer={
        <ScreenFooter>
          <ScreenFooterButton size="lg" onPress={start}>
            Start today
          </ScreenFooterButton>
        </ScreenFooter>
      }
    >
      {hasUsual ? (
        <Surface padding="lg" style={styles.card}>
          <Text weight="700">Fill in the days you missed?</Text>
          <Choice
            title="Mostly my usual meals"
            subtitle="We'll add your usual day for each, editable"
            selected={choice === "usual"}
            onPress={() => {
              setPicked("usual");
            }}
          />
          <Choice
            title="Leave them empty"
            subtitle="They won't count toward averages"
            selected={choice === "empty"}
            onPress={() => {
              setPicked("empty");
            }}
          />
        </Surface>
      ) : null}
    </MomentScreen>
  );
}

const styles = StyleSheet.create({ card: { gap: space.md } });
