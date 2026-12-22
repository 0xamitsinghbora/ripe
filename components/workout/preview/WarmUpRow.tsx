import { FlameIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import IconTile from "@/components/ui/IconTile";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { space } from "@/lib/ui/tokens";
import { warmUpMoves } from "@/lib/workout/warmUp";

type Props = { minutes: number; exercises: readonly { muscleGroup: string }[] };

/** The warm-up is part of the workout, so it leads the list. */
export default function WarmUpRow({ minutes, exercises }: Props) {
  const { data } = useProfile();
  return (
    <View style={styles.row} accessible>
      <IconTile family="water" icon={FlameIcon} size={40} />
      <View style={styles.text}>
        <Text weight="600">Warm-up</Text>
        <Text variant="caption" tone="textSecondary">
          {`${minutes} min · ${warmUpMoves(exercises.map((ex) => ex.muscleGroup), data?.injuries)}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
