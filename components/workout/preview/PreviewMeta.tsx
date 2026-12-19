import { ClockIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = { minutes: number; exercises: number; place: string | null };

/** "45 min, 5 exercises, Full gym". */
export default function PreviewMeta({ minutes, exercises, place }: Props) {
  const { color } = useColors();
  return (
    <View style={styles.row}>
      <View style={styles.item}>
        <ClockIcon size={14} color={color("textSecondary")} />
        <Text variant="caption" tone="textSecondary" numeric>
          {`${minutes} min`}
        </Text>
      </View>
      <Text variant="caption" tone="textSecondary" numeric>
        {exercises === 1 ? "1 exercise" : `${exercises} exercises`}
      </Text>
      {place ? (
        <Text variant="caption" tone="textSecondary">
          {place}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", columnGap: space.lg, rowGap: space.xs, paddingHorizontal: space.xs },
  item: { flexDirection: "row", alignItems: "center", gap: space.xs },
});
