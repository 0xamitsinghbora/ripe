import { useRouter } from "expo-router";
import { CameraIcon, MicIcon, PencilIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import IconTile from "@/components/ui/IconTile";
import PressableRow from "@/components/ui/PressableRow";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { requestCapture } from "@/lib/capture/captureBus";
import { space } from "@/lib/ui/tokens";
import HomeWorkoutCard from "./HomeWorkoutCard";

function Way({ icon, title, detail, onPress }: { icon: LucideIcon; title: string; detail: string; onPress: () => void }) {
  return (
    <PressableRow accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={onPress} style={styles.way}>
      <IconTile family="neutral" icon={icon} />
      <View style={styles.text}>
        <Text weight="700">{title}</Text>
        <Text variant="caption" tone="textSecondary">
          {detail}
        </Text>
      </View>
    </PressableRow>
  );
}

/** Before the first meal there is nothing to show, so the screen teaches the one thing to do. */
export default function HomeFirstDay() {
  const router = useRouter();
  return (
    <>
      <Surface padding="none" style={styles.card}>
        <Text variant="title2" accessibilityRole="header" style={styles.title}>
          Log your first meal
        </Text>
        <Way
          icon={CameraIcon}
          title="Snap your plate"
          detail="We read what is on it"
          onPress={() => {
            router.push("/app/(add)/camera");
          }}
        />
        <Way
          icon={PencilIcon}
          title="Type it"
          detail={'"2 rotis and dal" is enough'}
          onPress={() => {
            requestCapture("type");
          }}
        />
        <Way
          icon={MicIcon}
          title="Say it"
          detail="Handy while you cook"
          onPress={() => {
            requestCapture("say");
          }}
        />
      </Surface>
      <HomeWorkoutCard first />
    </>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: space.md },
  title: { paddingHorizontal: space.lg, paddingBottom: space.xs },
  way: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  text: { flex: 1, minWidth: 0 },
});
