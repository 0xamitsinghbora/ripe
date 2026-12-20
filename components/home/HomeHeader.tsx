import { useRouter } from "expo-router";
import { ChevronDownIcon, ChevronUpIcon, MessageCircleIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useLargeText from "@/lib/ui/useLargeText";
import { formatLocalDate } from "@/lib/units/temporal";
import HomeStreakPill from "./HomeStreakPill";

type Props = {
  date: Date;
  title: string;
  isToday: boolean;
  /** The week strip under the header. Left out on the first day: there is no other day to see. */
  week?: { open: boolean; onToggle: () => void };
};

/** The date (tap it for the week), the coach, the greeting, and the streak. */
export default function HomeHeader({ date, title, isToday, week }: Props) {
  const { color } = useColors();
  const router = useRouter();
  const isLarge = useLargeText();
  const label = formatLocalDate(date, { weekday: "long", day: "numeric", month: "long" });
  const Chevron = week?.open ? ChevronUpIcon : ChevronDownIcon;
  const dateText = (
    // The trailing space is slack: without it Android can wrap the month out of sight by a fraction of a pixel.
    <Text variant="caption" weight="600" tone="textSecondary">
      {`${label} `}
    </Text>
  );
  return (
    <View>
      <View style={styles.top}>
        {week ? (
          <PressableScale
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={`${label}. ${week.open ? "Hide the week" : "Show the week"}`}
            accessibilityState={{ expanded: week.open }}
            onPress={week.onToggle}
            style={styles.date}
          >
            {dateText}
            <Chevron size={14} strokeWidth={2.2} color={color("textSecondary")} />
          </PressableScale>
        ) : (
          dateText
        )}
        <Chip
          label="Ask coach"
          accessibilityRole="button"
          icon={<MessageCircleIcon size={16} strokeWidth={2.2} color={color("text")} />}
          onPress={() => {
            router.push("/app/(coach)/coach");
          }}
        />
      </View>
      <View style={isLarge ? styles.column : styles.row}>
        <Title size="screen" accessibilityRole="header" numberOfLines={isLarge ? undefined : 1} adjustsFontSizeToFit={!isLarge} style={isLarge ? null : styles.title}>
          {title}
        </Title>
        {isToday ? <HomeStreakPill /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  date: { flexDirection: "row", alignItems: "center", flexShrink: 1, gap: space.xs },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  column: { alignItems: "flex-start", gap: space.xs },
  title: { flex: 1, minWidth: 0 },
});
