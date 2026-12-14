import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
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
  const sexLabel = data?.sex === "male" ? "Male" : "Female";
  const about = data ? `${age} years old, ${sexLabel}` : null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text variant="title1" style={styles.title}>
          Profile
        </Text>
        {about ? (
          <Text variant="subhead" tone="textSecondary">
            {about}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.lg,
  },
  header: {
    gap: space.xs,
  },
  title: {
    paddingTop: space.sm,
  },
});
