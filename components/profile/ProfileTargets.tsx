import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { minTouch, radius, space, type FamilyKey } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useLargeText from "@/lib/ui/useLargeText";
import type { Targets } from "@/shared/domain";
import { formatInteger } from "@/shared/math";

function Macro({ family, label, grams }: { family: FamilyKey; label: string; grams: number }) {
  const { data: dot, ink } = useColorFamily(family);
  const isLarge = useLargeText();
  return (
    <View accessible accessibilityLabel={`${Math.round(grams)} g ${label}`} style={[styles.column, isLarge && styles.half]}>
      <Text variant="headline" weight="800" numeric numberOfLines={1} adjustsFontSizeToFit>
        {`${Math.round(grams)} g`}
      </Text>
      <View style={styles.label}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text variant="caption" weight="600" color={ink} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}

/** What a day is made of, with the way to change it. */
export default function ProfileTargets({ targets }: { targets: Targets }) {
  const router = useRouter();
  const isLarge = useLargeText();
  return (
    <Surface padding="lg" style={styles.card}>
      <View style={styles.head}>
        <Text weight="800" accessibilityRole="header">
          Daily targets
        </Text>
        <PressableScale
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Change daily targets"
          onPress={() => {
            router.push("/app/(settings)/targets");
          }}
          style={styles.changeBtn}
        >
          <Text variant="subhead" weight="700" style={styles.change}>
            Change
          </Text>
        </PressableScale>
      </View>
      <View style={[styles.columns, isLarge && styles.wrapped]}>
        <View accessible accessibilityLabel={`${Math.round(targets.calories)} kcal`} style={[styles.column, isLarge && styles.half]}>
          <Text variant="headline" weight="800" numeric numberOfLines={1} adjustsFontSizeToFit>
            {formatInteger(targets.calories)}
          </Text>
          <Text variant="caption" weight="600" tone="textSecondary">
            kcal
          </Text>
        </View>
        <Macro family="protein" label="protein" grams={targets.protein} />
        <Macro family="carbs" label="carbs" grams={targets.carbs} />
        <Macro family="fat" label="fat" grams={targets.fat} />
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  changeBtn: { minHeight: minTouch, minWidth: minTouch, justifyContent: "center", alignItems: "flex-end" },
  change: {},
  columns: { flexDirection: "row", gap: space.xs },
  column: { flex: 1, minWidth: 0, gap: 2 },
  // Large text: two by two.
  wrapped: { flexWrap: "wrap", rowGap: space.md },
  half: { flexGrow: 0, flexShrink: 0, flexBasis: "48%" },
  label: { flexDirection: "row", alignItems: "center", gap: space.xs },
  dot: { width: 7, height: 7, borderRadius: radius.full, flexShrink: 0 },
});
