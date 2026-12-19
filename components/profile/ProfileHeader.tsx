import { StyleSheet, View } from "react-native";
import CharacterAvatar from "@/components/body/CharacterAvatar";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { bodyPictures } from "@/lib/body/goalPicture";
import { profileSubtitle } from "@/lib/profile/profileSummary";
import { space } from "@/lib/ui/tokens";
import type { Profile } from "@/shared/domain";

/** Your character, "You", and what the plan is doing. Never a name or an initial. */
export default function ProfileHeader({ profile, now }: { profile: Profile; now: number }) {
  const { data } = profile;
  return (
    <View style={styles.row}>
      {data ? <CharacterAvatar source={bodyPictures(data).now} /> : null}
      <View style={styles.text}>
        <Title size="screen" accessibilityRole="header">
          You
        </Title>
        <Text variant="caption" weight="500" tone="textSecondary" numeric>
          {profileSubtitle(profile, now)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0 },
});
