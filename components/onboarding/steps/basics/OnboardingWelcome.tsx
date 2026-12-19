import { CalendarIcon, CameraIcon, DumbbellIcon, LeafIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import Text from "@/components/ui/Text";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { continuousCurve, radius, space, type FamilyKey } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useAfterSignIn from "../../useAfterSignIn";

const POINTS: { family: FamilyKey; icon: LucideIcon; name: string; detail: string }[] = [
  { family: "protein", icon: CameraIcon, name: "Snap a plate, type it or say it", detail: "Logged in seconds" },
  {
    family: "carbs",
    icon: CalendarIcon,
    name: "A meal plan that fits your day",
    detail: "Indian food, your cooking time",
  },
  { family: "train", icon: DumbbellIcon, name: "Workouts built for you", detail: "At home or in the gym" },
];

/** The first screen: one sentence on what Ripe does, then what you get. */
export default function OnboardingWelcome() {
  const { color } = useColors();
  return (
    <View style={styles.container}>
      <View style={[styles.mark, continuousCurve, { backgroundColor: color("accent") }]}>
        <LeafIcon size={30} strokeWidth={2} color={color("onAccent")} />
      </View>
      <Text variant="headlineXl" accessibilityRole="header">
        Eat well and train well, without counting all day.
      </Text>
      <View style={styles.points}>
        {POINTS.map((point) => (
          <View key={point.name} style={styles.point}>
            <IconTile family={point.family} icon={point.icon} />
            <View style={styles.pointText}>
              <Text weight="700">{point.name}</Text>
              <Text variant="caption" tone="textSecondary">
                {point.detail}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Below "Get started": straight to a cloud backup for people coming back. */
export function HaveAccountButton() {
  const afterSignIn = useAfterSignIn();
  return (
    <Button
      variant="text"
      onPress={() => {
        openAuthSheet({
          reason: "Sign in to restore your cloud backup and Ripe Pro subscription.",
          onSignedIn: afterSignIn,
        });
      }}
    >
      I already have an account
    </Button>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: "center", gap: 22 },
  mark: { width: 64, height: 64, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  points: { gap: space.lg },
  point: { flexDirection: "row", alignItems: "center", gap: space.md },
  pointText: { flex: 1, minWidth: 0, gap: 2 },
});
