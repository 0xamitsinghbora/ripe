import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { UserRoundIcon } from "lucide-react-native";

import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { leaveFamily, removeFamilyMember } from "@/lib/api/client";
import { memberRoles, memberStatusLine } from "@/lib/family/familyView";
import { useFamilyAction } from "@/lib/family/useFamilyAction";
import { space } from "@/lib/ui/tokens";
import type { Family, FamilyMember } from "@/shared/family";
import FamilyInviteCard from "./FamilyInviteCard";
import FamilyMeSection from "./FamilyMeSection";

type Props = {
  family: Family;
  me: FamilyMember;
  /** Local day, "yyyy-MM-dd": statuses from another day are old. */
  today: string;
};

/** "Cook · Protein at 45% · Workout done": roles for everyone, the day only for the head. */
function memberSubtitle(member: FamilyMember, today: string, showStatus: boolean): string | undefined {
  const parts = memberRoles(member);
  if (showStatus) {
    const line = memberStatusLine(member, today);
    parts.push(line.text);
    if (line.workoutDone) parts.push("Workout done");
  }
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

/** In a family: who's in it, how their day is going (for the head), and your settings. */
export default function FamilyHome({ family, me, today }: Props) {
  const { pending, run } = useFamilyAction();
  const [removing, setRemoving] = useState<FamilyMember | null>(null);
  const [leaving, setLeaving] = useState(false);
  const isHead = me.role === "head";
  const others = family.members.length - 1;

  const remove = async (member: FamilyMember) => {
    const result = await run("remove", () => removeFamilyMember(member.userId));
    if (result.ok) Toast.show({ text: `${member.displayName} removed from the family` });
    else if (result.message) Toast.show({ text: result.message, variant: "error" });
  };

  const leave = async () => {
    const result = await run("leave", leaveFamily);
    if (result.ok) Toast.show({ text: `You left ${family.name}` });
    else if (result.message) Toast.show({ text: result.message, variant: "error" });
  };

  const leaveDescription = [
    "Your plan and logs stay with you.",
    isHead && others > 0 ? "The person who joined first after you becomes head." : null,
    others === 0 ? "You're the last one, so the family closes." : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <View style={styles.stack}>
      <View style={styles.header}>
        <Title variant="title2" serif>
          {family.name}
        </Title>
        <Text tone="textSecondary">
          {isHead
            ? "Everyone keeps their own plan. You see how each person's day is going, if they share it."
            : "Everyone keeps their own plan. Whoever cooks gets one list for all of you."}
        </Text>
      </View>

      <ListSection
        title="Members"
        footer={isHead ? "Shown as a percent of each person's own targets. Weight and body details are never shared." : undefined}
      >
        {family.members.map((member) => {
          const mine = member.userId === me.userId;
          return (
            <ListRow
              key={member.userId}
              icon={UserRoundIcon}
              title={mine ? `${member.displayName} (you)` : member.displayName}
              subtitle={memberSubtitle(member, today, isHead)}
              chevron={false}
              trailing={
                isHead && !mine ? (
                  <Button
                    variant="text"
                    size="sm"
                    disabled={pending !== null}
                    accessibilityLabel={`Remove ${member.displayName} from the family`}
                    onPress={() => {
                      setRemoving(member);
                    }}
                  >
                    Remove
                  </Button>
                ) : undefined
              }
            />
          );
        })}
      </ListSection>

      {isHead && family.inviteCode ? (
        <FamilyInviteCard code={family.inviteCode} memberCount={family.members.length} />
      ) : null}

      <FamilyMeSection key={me.displayName} me={me} />

      <ListSection>
        <ListRow
          title={pending === "leave" ? "Leaving…" : "Leave family"}
          destructive
          chevron={false}
          disabled={pending !== null}
          onPress={() => {
            setLeaving(true);
          }}
        />
      </ListSection>

      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        destructive
        title={`Remove ${removing?.displayName ?? ""} from the family?`}
        description={`${removing?.displayName ?? "They"} will stop seeing the family. Their own plan and logs stay with them, and they can rejoin with the code.`}
        confirmText="Remove"
        cancelText="Keep"
        onConfirm={() => {
          if (removing) void remove(removing);
          setRemoving(null);
        }}
      />

      <AlertDialog
        open={leaving}
        onOpenChange={setLeaving}
        destructive
        title={`Leave ${family.name}?`}
        description={leaveDescription}
        confirmText="Leave family"
        cancelText="Stay"
        onConfirm={() => {
          setLeaving(false);
          void leave();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    paddingTop: space.lg,
    paddingBottom: space["2xl"],
    gap: space.lg,
  },
  header: {
    gap: space.sm,
  },
});
