import { useState } from "react";
import { StyleSheet, View } from "react-native";

import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { createFamily, joinFamily } from "@/lib/api/client";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { isCompleteInviteCode } from "@/lib/family/familyView";
import { FAMILY_SIGN_IN_REASON, useFamilyAction } from "@/lib/family/useFamilyAction";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { FAMILY_INVITE_CODE_LENGTH, FAMILY_NAME_MAX, normalizeInviteCode } from "@/shared/family";

type Props = { signedIn: boolean };

/** Not in a family yet: start one, or join with a code from the head. */
export default function FamilyStart({ signedIn }: Props) {
  const { pending, run } = useFamilyAction();
  const [yourName, setYourName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [code, setCode] = useState("");
  const [nameError, setNameError] = useState<string>();
  const [familyNameError, setFamilyNameError] = useState<string>();
  const [codeError, setCodeError] = useState<string>();

  const checkYourName = () => {
    const ok = yourName.trim().length > 0;
    setNameError(ok ? undefined : "Enter the name your family knows you by");
    return ok;
  };

  const start = async () => {
    const nameOk = checkYourName();
    const familyOk = familyName.trim().length > 0;
    setFamilyNameError(familyOk ? undefined : "Give your family a name, like “The Sharmas”");
    if (!nameOk || !familyOk) return;
    const result = await run("create", () =>
      createFamily({ name: familyName.trim(), displayName: yourName.trim() }),
    );
    if (result.ok) {
      haptic.success();
      Toast.show({ text: "Family started. Share the code to invite them.", variant: "success" });
    } else if (result.message) Toast.show({ text: result.message, variant: "error" });
  };

  const join = async () => {
    const nameOk = checkYourName();
    const codeOk = isCompleteInviteCode(code);
    setCodeError(codeOk ? undefined : `Enter all ${FAMILY_INVITE_CODE_LENGTH} characters of the code`);
    if (!nameOk || !codeOk) return;
    const result = await run("join", () =>
      joinFamily({ code: normalizeInviteCode(code), displayName: yourName.trim() }),
    );
    if (result.ok) {
      haptic.success();
      Toast.show({ text: "You're in the family", variant: "success" });
    } else if (result.message) setCodeError(result.message);
  };

  if (!signedIn) {
    return (
      <Surface padding="lg" style={styles.card}>
        <Title variant="title2" serif>
          Plan meals for the whole family
        </Title>
        <Text tone="textSecondary">
          Everyone keeps their own plan. You cook once. Linking needs an account, so each person signs in on their own
          phone.
        </Text>
        <Button
          onPress={() => {
            openAuthSheet({ reason: FAMILY_SIGN_IN_REASON });
          }}
        >
          Sign in to start
        </Button>
      </Surface>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.intro}>
        <Title variant="title2" serif>
          Plan meals for the whole family
        </Title>
        <Text tone="textSecondary">Everyone keeps their own plan. You cook once.</Text>
      </View>

      <Surface padding="lg" style={styles.card}>
        <Text variant="overline" tone="textSecondary">
          What should your family call you?
        </Text>
        <TextInput
          value={yourName}
          onChangeText={(text) => {
            setYourName(text);
            if (nameError) setNameError(undefined);
          }}
          placeholder="Mum"
          maxLength={FAMILY_NAME_MAX}
          autoComplete="off"
          accessibilityLabel="What should your family call you?"
        />
        {nameError ? (
          <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
            {nameError}
          </Text>
        ) : (
          <Text variant="caption" tone="textSecondary">
            Only your family sees this.
          </Text>
        )}
      </Surface>

      <Surface padding="lg" style={styles.card}>
        <Text variant="headline">Start a family</Text>
        <Text variant="caption" tone="textSecondary">
          You’ll get a code to share.
        </Text>
        <TextInput
          value={familyName}
          onChangeText={(text) => {
            setFamilyName(text);
            if (familyNameError) setFamilyNameError(undefined);
          }}
          placeholder="The Sharmas"
          maxLength={FAMILY_NAME_MAX}
          accessibilityLabel="Family name"
        />
        {familyNameError ? (
          <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
            {familyNameError}
          </Text>
        ) : null}
        <Button
          onPress={() => void start()}
          disabled={pending !== null}
        >
          {pending === "create" ? "Starting…" : "Start a family"}
        </Button>
      </Surface>

      <Surface tone="raised" padding="lg" style={styles.card}>
        <Text variant="headline">Join with a code</Text>
        <Text variant="caption" tone="textSecondary">
          From the person who set it up.
        </Text>
        <TextInput
          value={code}
          onChangeText={(text) => {
            setCode(text);
            if (codeError) setCodeError(undefined);
          }}
          placeholder="ABCD 2345"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={FAMILY_INVITE_CODE_LENGTH + 2}
          accessibilityLabel="Family code"
        />
        {codeError ? (
          <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
            {codeError}
          </Text>
        ) : null}
        <Button
          variant="secondary"
          onPress={() => void join()}
          disabled={pending !== null}
        >
          {pending === "join" ? "Joining…" : "Join family"}
        </Button>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    paddingTop: space.lg,
    paddingBottom: space["3xl"],
    gap: space.lg,
  },
  intro: {
    gap: space.sm,
  },
  card: {
    gap: space.md,
  },
});
