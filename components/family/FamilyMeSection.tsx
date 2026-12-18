import { useState } from "react";
import { StyleSheet, View } from "react-native";

import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { updateFamilyMe } from "@/lib/api/client";
import { useFamilyAction } from "@/lib/family/useFamilyAction";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import type { FamilyMemberUpdateRequest } from "@/shared/api";
import { FAMILY_NAME_MAX, type FamilyMember } from "@/shared/family";

type Props = { me: FamilyMember };

/** The signed-in member's own settings: sharing, cooking and their name. */
export default function FamilyMeSection({ me }: Props) {
  const { pending, run } = useFamilyAction();
  // Switches move at once; the server's answer replaces these, a failure puts them back.
  const [share, setShare] = useState<boolean>();
  const [cook, setCook] = useState<boolean>();
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(me.displayName);
  const [nameError, setNameError] = useState<string>();

  const update = async (key: string, body: FamilyMemberUpdateRequest, undo: () => void) => {
    const result = await run(key, () => updateFamilyMe(body));
    undo();
    if (!result.ok && result.message) Toast.show({ text: result.message, variant: "error" });
    return result.ok;
  };

  const saveName = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Enter the name your family knows you by");
      return;
    }
    if (trimmed === me.displayName) {
      setEditingName(false);
      return;
    }
    if (await update("name", { displayName: trimmed }, () => undefined)) {
      haptic.success();
      setEditingName(false);
    }
  };

  return (
    <View style={styles.stack}>
      <ListSection title="You in this family">
        {me.role === "head" ? null : (
          <ListRow
            title="Show my day to the head"
            subtitle="Calories, protein and water as a percent, and workouts. Never your weight."
            chevron={false}
            trailing={
              <Switch
                value={share ?? me.shareStatus}
                onValueChange={(on) => {
                  setShare(on);
                  void update("share", { shareStatus: on }, () => {
                    setShare(undefined);
                  });
                }}
                accessibilityLabel="Show my day to the head"
              />
            }
          />
        )}
        <ListRow
          title="I cook for the family"
          subtitle="Get one prep list for everyone's planned meals"
          chevron={false}
          trailing={
            <Switch
              value={cook ?? me.isCook}
              onValueChange={(on) => {
                setCook(on);
                void update("cook", { isCook: on }, () => {
                  setCook(undefined);
                });
              }}
              accessibilityLabel="I cook for the family"
            />
          }
        />
        {editingName ? null : (
          <ListRow
            title="Name in the family"
            value={me.displayName}
            onPress={() => {
              setName(me.displayName);
              setNameError(undefined);
              setEditingName(true);
            }}
          />
        )}
      </ListSection>

      {editingName ? (
        <Surface padding="lg" style={styles.card}>
          <TextInput
            label="Name in the family"
            value={name}
            onChangeText={(text) => {
              setName(text);
              if (nameError) setNameError(undefined);
            }}
            maxLength={FAMILY_NAME_MAX}
            autoFocus
            autoComplete="off"
            returnKeyType="done"
            onSubmitEditing={() => void saveName()}
          />
          {nameError ? (
            <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
              {nameError}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button style={styles.flex} disabled={pending !== null} onPress={() => void saveName()}>
              {pending === "name" ? "Saving…" : "Save name"}
            </Button>
            <Button
              variant="text"
              onPress={() => {
                setEditingName(false);
              }}
            >
              Cancel
            </Button>
          </View>
        </Surface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: space.md,
  },
  card: {
    gap: space.md,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  flex: {
    flexGrow: 1,
  },
});
