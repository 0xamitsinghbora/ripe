import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { ProfileData } from "@/shared/domain";
import { StyleSheet, View } from "react-native";

type Props = {
  data?: ProfileData;
  age: number;
};

/**
 * The page title and a quick summary of the user's profile.
 */
export default function ProfileHeader({
  data,
  age,
}: Props) {
  const { color } = useColors();
  const sexLabel = data?.sex === "male" ? "Male" : "Female";
  const about = data ? `${age} yrs · ${sexLabel}` : null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Title variant="title1" style={styles.title}>
          Profile
        </Title>
        {about ? (
          <View
            style={[
              styles.pill,
              continuousCurve,
              { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
            ]}
          >
            <Text variant="caption" weight="600" tone="textSecondary" numeric>
              {about}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: space.xs,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  title: {
    flexShrink: 1,
  },
  pill: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
