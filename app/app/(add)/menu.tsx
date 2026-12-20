import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CheckIcon, PlusIcon, UtensilsIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import AnalysingStatus from "@/components/meal/AnalysingStatus";
import MenuPickBoxes from "@/components/meal/MenuPickBoxes";
import EmptyState from "@/components/ui/EmptyState";
import IconTile from "@/components/ui/IconTile";
import ModalHeader from "@/components/ui/ModalHeader";
import PressableScale from "@/components/ui/PressableScale";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useMealsOfDay, useProfile } from "@/lib/db/hooks";
import { deleteMeal } from "@/lib/db/repositories/mealRepository";
import { logManualMeal } from "@/lib/meal/logManualMeal";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { MEAL_TYPE_OPTIONS } from "@/lib/meal/mealTypes";
import { menuPickAmount, menuPickMacros } from "@/lib/meal/menuPick";
import { menuScanContext } from "@/lib/meal/menuScanContext";
import useMenuScan from "@/lib/meal/useMenuScan";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { useDayCalorieTarget } from "@/lib/nutrition/useDayCalorieTarget";
import { dayOf, isLogged } from "@/lib/progress/streaks";
import safeGoBack from "@/lib/ui/safeGoBack";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { MenuScanPick } from "@/shared/api";
import { dayRollover } from "@/shared/domain";
import { formatNumber } from "@/shared/math";

const STAGES = ["Reading the menu…", "Finding what fits your day…", "Almost there…"] as const;

/** DT-07: up to three dishes off a menu that fit what's left of the day, each with its reason. */
export default function MenuScreen() {
  const router = useRouter();
  const { color } = useColors();
  const { photoUri, slot: slotParam } = useLocalSearchParams<{ photoUri?: string; slot?: string }>();
  const [slot] = useState(() => MEAL_TYPE_OPTIONS.find((o) => o.value === slotParam)?.value ?? currentSlot());
  const { data, targets } = useProfile();
  const [today] = useState(() => dayOf(Date.now(), dayRollover(data)));
  const target = useDayCalorieTarget(today).calories;
  const eaten = useMealsOfDay(today).filter(isLogged);
  const { scan, retry } = useMenuScan(
    photoUri,
    menuScanContext({
      targetKcal: target,
      targetProtein: targets.protein,
      eaten,
      diet: data?.dietaryPreference,
      allergies: data?.allergies?.filter((a) => a !== "none"),
    }),
  );
  // Each dish logged from here, and the meal it became.
  const [logged, setLogged] = useState<Record<string, string>>({});
  const left = Math.round(target - calculateDayTotals(eaten).macros.calories);

  useEffect(() => {
    if (scan.status === "pro") router.replace("/app/(settings)/pro");
  }, [scan.status, router]);

  const close = () => {
    safeGoBack(router);
  };
  const log = (pick: MenuScanPick) => {
    const mealId = logManualMeal({ name: pick.name, mealType: slot, ...menuPickMacros(pick) });
    setLogged((prev) => ({ ...prev, [pick.name]: mealId }));
    showMealLogged(mealId, slot, () => {
      deleteMeal(mealId);
      setLogged(({ [pick.name]: _undone, ...rest }) => rest);
    });
  };

  const result = scan.status === "ready" ? scan.result : undefined;
  const picks = result?.picks ?? [];
  const isOffline = scan.status === "failed" && scan.offline;

  return (
    <ScreenMain edges={["top"]} style={styles.screen}>
      <ModalHeader title="Menu" onClose={close} style={styles.header} />
      <ScreenMainScrollView safeAreaProps={{ edges: ["bottom"], style: styles.scroll }}>
        {photoUri ? (
          <View style={styles.photo}>
            <MenuPhoto uri={photoUri} picks={picks} />
          </View>
        ) : null}
        <View style={styles.body}>
          {scan.status === "reading" ? (
            <AnalysingStatus stages={STAGES} hint="Usually 5 to 10 seconds." />
          ) : scan.status === "failed" || (result && picks.length === 0) ? (
            <EmptyState
              icon={UtensilsIcon}
              title={isOffline ? "Couldn't reach Ripe" : "Couldn't read this menu"}
              message={
                isOffline
                  ? "Check your connection and try again. Your photo is still here."
                  : "Try one page at a time, flat and in good light."
              }
              actionLabel={scan.status === "failed" && photoUri ? "Try again" : "Take another photo"}
              onAction={() => {
                if (scan.status === "failed" && photoUri) retry();
                else router.replace({ pathname: "/app/(add)/camera", params: { mode: "menu" } });
              }}
            />
          ) : scan.status === "pro" ? (
            // Only seen when another screen was on top and Ripe Pro opened over that one.
            <EmptyState
              icon={UtensilsIcon}
              title="Menus are part of Ripe Pro"
              message="Snap a menu and see the dishes that fit your day."
              actionLabel="See Ripe Pro"
              onAction={() => {
                router.replace("/app/(settings)/pro");
              }}
            />
          ) : result ? (
            <>
              <View>
                <Text variant="caption" tone="textSecondary" numeric>
                  {left >= 0 ? `${formatNumber(left)} kcal left today` : "Your day is full, and dinner out is fine"}
                </Text>
                <Text variant="title2" accessibilityRole="header">
                  Best picks for you
                </Text>
              </View>
              <Surface padding="none">
                {picks.map((pick, i) => {
                  const isIn = pick.name in logged;
                  return (
                    <View key={pick.name}>
                      {i > 0 ? <View style={[styles.line, { backgroundColor: color("border") }]} /> : null}
                      <View style={styles.row}>
                        <IconTile family={(pick.proteinG ?? 0) >= 20 ? "protein" : "fiber"} icon={UtensilsIcon} size={40} />
                        <View style={styles.text}>
                          <Text weight="700">{pick.name}</Text>
                          <Text variant="caption" tone="textSecondary" numeric>
                            {menuPickAmount(pick)}
                          </Text>
                          <Text variant="caption" weight="700" numeric>
                            {pick.reason}
                          </Text>
                        </View>
                        <PressableScale
                          hitSlop={4}
                          disabled={isIn}
                          accessibilityRole="button"
                          accessibilityLabel={isIn ? `${pick.name} logged` : `Log ${pick.name}`}
                          accessibilityState={{ disabled: isIn }}
                          onPress={() => {
                            log(pick);
                          }}
                          style={[styles.add, { backgroundColor: color(isIn ? "accent" : "fill") }]}
                        >
                          {isIn ? (
                            <CheckIcon size={16} strokeWidth={2.6} color={color("onAccent")} />
                          ) : (
                            <PlusIcon size={16} strokeWidth={2.4} color={color("text")} />
                          )}
                        </PressableScale>
                      </View>
                    </View>
                  );
                })}
              </Surface>
              {result.note ? (
                <Text variant="caption" tone="textSecondary" numeric>
                  {result.note}
                </Text>
              ) : null}
            </>
          ) : null}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

/** The photo, with a soft mark over each picked line the reading placed. */
function MenuPhoto({ uri, picks }: { uri: string; picks: readonly MenuScanPick[] }) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  return (
    <>
      <Image
        source={{ uri }}
        contentFit="cover"
        accessibilityLabel="Your menu photo"
        style={StyleSheet.absoluteFill}
        onLoad={({ source }) => {
          setSize({ width: source.width, height: source.height });
        }}
      />
      <MenuPickBoxes picks={picks} photo={size} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  header: { paddingHorizontal: gutter },
  scroll: { paddingHorizontal: 0 },
  photo: { height: 300, marginTop: space.md },
  body: { paddingHorizontal: gutter, paddingTop: space.lg, gap: space.md },
  line: { height: StyleSheet.hairlineWidth, marginStart: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  text: { flex: 1, minWidth: 0, gap: 2 },
  add: { width: 36, height: 36, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
