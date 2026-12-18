import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";

import FamilyHome from "@/components/family/FamilyHome";
import FamilyStart from "@/components/family/FamilyStart";
import Skeleton from "@/components/ui/Skeleton";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { ApiRequestError } from "@/lib/api/errors";
import { useAuthSession } from "@/lib/auth/authClient";
import { useProfile } from "@/lib/db/hooks";
import { refreshFamily, saveFamily, useFamily } from "@/lib/family/familySync";
import { myMember } from "@/lib/family/familyView";
import { dayKey } from "@/lib/mealPlan/planDay";
import { radius, space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";
import { dayRollover } from "@/shared/domain";
import { dayOf } from "@/shared/math";

/** NF-01: start or join a family, see who's in it, and set what you share. */
export default function FamilyScreen() {
  const session = useAuthSession();
  const family = useFamily();
  const profile = useProfile();
  const userId = session?.user.id;
  // Without a stored family, wait for the server before offering to start one:
  // this person may have joined on another phone.
  const [checking, setChecking] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let live = true;
      setChecking(true);
      refreshFamily()
        .catch((error: unknown) => {
          if (error instanceof ApiRequestError && error.code === "unauthorized") saveFamily(null);
          else logError("family screen refresh", error);
        })
        .finally(() => {
          if (live) setChecking(false);
        });
      return () => {
        live = false;
      };
    }, [userId]),
  );

  const me = family ? myMember(family, userId) : undefined;
  const today = dayKey(new Date(dayOf(Date.now(), dayRollover(profile.data))));

  let body: React.ReactNode;
  if (family && me) body = <FamilyHome family={family} me={me} today={today} />;
  else if (userId && checking) {
    body = (
      <View style={styles.loading} accessibilityLabel="Loading your family">
        <Skeleton style={styles.titleBlock} />
        <Skeleton style={styles.cardBlock} />
        <Skeleton style={styles.cardBlock} />
      </View>
    );
  } else body = <FamilyStart signedIn={userId !== undefined} />;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        scrollViewProps={{ keyboardShouldPersistTaps: "handled" }}
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        {body}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  loading: {
    paddingTop: space.lg,
    gap: space.lg,
  },
  titleBlock: {
    height: space["2xl"],
    width: "60%",
    borderRadius: radius.sm,
  },
  cardBlock: {
    height: space["2xl"] * 5,
    borderRadius: radius.lg,
  },
});
