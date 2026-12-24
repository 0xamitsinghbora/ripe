import { useRouter } from "expo-router";
import { ChevronRightIcon, DropletsIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import {
  EMPTY_OWNED_PRODUCTS,
  EMPTY_PAUSED_ACTIVES,
  EMPTY_PROFILE_EXTRAS,
  EMPTY_ROUTINE_LOGS,
  SKIN_OWNED_PRODUCTS_KEY,
  SKIN_PAUSED_ACTIVES_KEY,
  SKIN_PROFILE_EXTRAS_KEY,
  SKIN_ROUTINE_LOGS_KEY,
  type SkinProfileExtras,
} from "@/lib/db/repositories/skinRepository";
import { skinDayKey, type SkinRoutineLogs } from "@/lib/skin/skinTrackerMath";
import { useStoredJson } from "@/lib/storage/mmkv";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { maternityOf, normalizeSkinConcerns } from "@/shared/domain";
import {
  inferSkinClimate,
  skinRoutine,
  type SkinOwnedProduct,
} from "@/shared/skin/skinRoutine";

/**
 * Compact AM/PM routine check-off card shown on Today whenever the user has
 * at least one skin concern active. Zero extra work on cold start when unused.
 */
export default function SkinTodayCard() {
  const router = useRouter();
  const profile = useProfile();
  const concerns = normalizeSkinConcerns(profile.data?.skinConcerns);
  const { color } = useColors();
  const water = useColorFamily("water");
  const [logs] = useStoredJson<SkinRoutineLogs>(SKIN_ROUTINE_LOGS_KEY, EMPTY_ROUTINE_LOGS);
  const [extras] = useStoredJson<SkinProfileExtras>(
    SKIN_PROFILE_EXTRAS_KEY,
    EMPTY_PROFILE_EXTRAS,
  );
  const [ownedProducts] = useStoredJson<SkinOwnedProduct[]>(
    SKIN_OWNED_PRODUCTS_KEY,
    EMPTY_OWNED_PRODUCTS,
  );
  const [pausedActives] = useStoredJson<string[]>(
    SKIN_PAUSED_ACTIVES_KEY,
    EMPTY_PAUSED_ACTIVES,
  );

  if (concerns.length === 0) return null;

  const routine = skinRoutine(concerns, {
    maternity: Boolean(maternityOf(profile.data)),
    climate:
      extras.climate ??
      inferSkinClimate({
        indianRegion: profile.data?.indianRegion,
        country: profile.data?.country,
      }),
    ownedProducts,
    pausedActives,
  });
  const todayLog = logs[skinDayKey()] ?? { am: [], pm: [] };
  const amDone = routine.am.filter((s) => todayLog.am.includes(s.kind)).length;
  const pmDone = routine.pm.filter((s) => todayLog.pm.includes(s.kind)).length;
  const allDone = amDone === routine.am.length && pmDone === routine.pm.length;

  return (
    <PressableScale
      onPress={() => {
        router.push("/app/(skin)");
      }}
      accessibilityRole="button"
      accessibilityLabel={`Skin routine: ${amDone} of ${routine.am.length} morning, ${pmDone} of ${routine.pm.length} evening`}
    >
      <Surface padding="md" style={styles.card}>
        <View style={[styles.badge, { backgroundColor: water.tint }]}>
          <DropletsIcon size={18} color={water.ink} />
        </View>
        <View style={styles.copy}>
          <Text variant="subhead" weight="700">
            Skin routine
          </Text>
          <Text variant="caption" tone="textSecondary" numeric>
            {allDone
              ? "Morning and evening done"
              : `${amDone}/${routine.am.length} AM · ${pmDone}/${routine.pm.length} PM today`}
          </Text>
        </View>
        <ChevronRightIcon size={18} color={color("textTertiary")} />
      </Surface>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
});
