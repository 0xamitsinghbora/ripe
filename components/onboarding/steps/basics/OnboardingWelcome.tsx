import { Image } from "expo-image";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { MessageSquareTextIcon, SaladIcon, TargetIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";

const icon = require("@/assets/images/icon.png") as number;

const POINTS: { key: "goal" | "meals" | "log"; title: string; description: string; Icon: LucideIcon }[] = [
  {
    key: "goal",
    title: "Pick the body you want",
    description: "See where you are today and choose your goal. We work out the calories and protein.",
    Icon: TargetIcon,
  },
  {
    key: "meals",
    title: "Meals from your kitchen",
    description: "Dal, roti, sabzi, idli: daily meal plans in your budget, veg or non-veg.",
    Icon: SaladIcon,
  },
  {
    key: "log",
    title: "Log by saying what you ate",
    description: "Type \"2 roti, 1 katori dal\" and we count it for you.",
    Icon: MessageSquareTextIcon,
  },
];

/**
 * The first screen: what the app does for them, before any question. The
 * questions that follow make more sense once they know what they're for.
 */
export default function OnboardingWelcome() {
  const { color } = useColors();

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <Image
          source={icon}
          style={[styles.icon, { backgroundColor: color("fill") }]}
          contentFit="cover"
          cachePolicy="disk"
          transition={200}
          accessibilityIgnoresInvertColors
        />
        <Text variant="title1">Get the body you want, eating the food you love</Text>
        <Text variant="body" tone="textSecondary">
          Ripe builds a plan around your body, your goal and your kitchen.
        </Text>
      </View>
      <View style={styles.points}>
        {POINTS.map(({ key, title, description, Icon }) => (
          <View key={key} style={styles.point}>
            <View style={[styles.pointIcon, { backgroundColor: color("accentSoft") }]}>
              <Icon size={22} color={color("accent")} />
            </View>
            <View style={styles.pointText}>
              <Text variant="headline">{title}</Text>
              <Text variant="subhead" tone="textSecondary">
                {description}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <Text variant="caption" tone="textSecondary">
        A few quick questions, about 2 minutes.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "center",
    gap: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xl,
  },
  hero: {
    gap: space.sm,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    marginBottom: space.xs,
  },
  points: {
    gap: space.md,
  },
  point: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  pointIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  pointText: {
    flex: 1,
    gap: 2,
  },
});
