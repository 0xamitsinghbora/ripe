import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import IconTile from "@/components/ui/IconTile";
import Text from "@/components/ui/Text";
import { space, type FamilyKey } from "@/lib/ui/tokens";

/** One line of the working: what it is, and the calories. */
export function WorkingRow({ label, value, isTotal = false }: { label: string; value: string; isTotal?: boolean }) {
  return (
    <View style={styles.working}>
      <Text variant="callout" weight={isTotal ? "700" : "500"} tone={isTotal ? "text" : "textSecondary"} style={styles.grow}>
        {label}
      </Text>
      <Text variant="callout" weight={isTotal ? "800" : "600"} numeric>
        {value}
      </Text>
    </View>
  );
}

/** A fact about the plan, with its family's icon. */
export function PlanFact({ family, icon, title, detail }: { family: FamilyKey; icon: LucideIcon; title: string; detail: string }) {
  return (
    <View style={styles.fact}>
      <IconTile family={family} icon={icon} size={40} />
      <View style={styles.factText}>
        <Text weight="700" numeric>
          {title}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric>
          {detail}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  working: { flexDirection: "row", gap: space.md },
  grow: { flex: 1, minWidth: 0 },
  fact: { flexDirection: "row", alignItems: "center", gap: space.md },
  factText: { flex: 1, minWidth: 0, gap: 2 },
});
