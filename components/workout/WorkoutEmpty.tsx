import { DumbbellIcon, PencilIcon, PlayIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import { useProfile } from "@/lib/db/hooks";
import { activeWorkoutKit } from "@/lib/travel/travelMode";
import { planPitch } from "@/lib/workout/planSetup";

type Props = { onBuild: () => void; onLog: () => void; onStarter: () => void };

/** TR-01: no plan yet. Have one built, or just train. */
export default function WorkoutEmpty({ onBuild, onLog, onStarter }: Props) {
  const data = useProfile().data;
  const pitch = planPitch(data && { ...data, workoutSessionMinutes: activeWorkoutKit(data).sessionMinutes });
  return (
    <View style={styles.wrap}>
      <Surface style={styles.card}>
        <IconTile family="train" icon={DumbbellIcon} size={52} />
        <Text variant="title2" weight="800" accessibilityRole="header">
          A workout plan that fits your week and your joints
        </Text>
        <Text tone="textSecondary">{pitch}</Text>
        <Button size="lg" onPress={onBuild}>
          Build my plan
        </Button>
      </Surface>
      <ListSection>
        <TileRow
          family="neutral"
          icon={PencilIcon}
          title="Log a workout you did"
          subtitle="Type, say or pick exercises"
          onPress={onLog}
        />
        <TileRow
          family="neutral"
          icon={PlayIcon}
          title="Try a 20-minute starter"
          subtitle="Full body, no equipment"
          onPress={onStarter}
        />
      </ListSection>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 14 }, card: { gap: 14 } });
