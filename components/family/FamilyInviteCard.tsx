import { Share, StyleSheet, View } from "react-native";
import { Share2Icon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { rotateFamilyInvite } from "@/lib/api/client";
import { familyInviteMessage, formatInviteCode } from "@/lib/family/familyView";
import { useFamilyAction } from "@/lib/family/useFamilyAction";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { FAMILY_MAX_MEMBERS } from "@/shared/family";

type Props = { code: string; memberCount: number };

/** Head only: the code others type to join. */
export default function FamilyInviteCard({ code, memberCount }: Props) {
  const { color } = useColors();
  const { pending, run } = useFamilyAction();
  const full = memberCount >= FAMILY_MAX_MEMBERS;

  const rotate = async () => {
    const result = await run("rotate", rotateFamilyInvite);
    if (result.ok) Toast.show({ text: "New code ready. The old one no longer works." });
    else if (result.message) Toast.show({ text: result.message, variant: "error" });
  };

  return (
    <Surface padding="lg" style={styles.card}>
      <Text variant="overline" tone="textSecondary">
        Invite code
      </Text>
      <Text
        variant="title1"
        style={styles.code}
        selectable
        accessibilityLabel={`Invite code ${code.split("").join(" ")}`}
      >
        {formatInviteCode(code)}
      </Text>
      <Text variant="caption" tone="textSecondary">
        {full
          ? `Your family is full: ${FAMILY_MAX_MEMBERS} people is the most.`
          : `${memberCount} of ${FAMILY_MAX_MEMBERS} people. Each person types this code on their own phone.`}
      </Text>
      <View style={styles.actions}>
        <Button
          style={styles.flex}
          disabled={full}
          icon={<Share2Icon size={16} color={color("onAccent")} />}
          onPress={() => void Share.share({ message: familyInviteMessage(code) })}
        >
          Share code
        </Button>
        <Button variant="text" disabled={pending !== null} onPress={() => void rotate()}>
          {pending === "rotate" ? "Getting a code…" : "Get a new code"}
        </Button>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
  },
  code: {
    letterSpacing: 2,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
    paddingTop: space.sm,
  },
  flex: {
    flexGrow: 1,
  },
});
