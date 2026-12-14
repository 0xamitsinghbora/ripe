import Stat from "@/components/ui/Stat";
import Text from "@/components/ui/Text";
import { StyleSheet, View } from "react-native";
import { round1 } from "@/shared/math";

type Props = {
  value: number | null;
  unit?: string;
  formatValue?: (value: number) => string;
  /** Percent change over the period, or null when there isn't enough data. */
  trend: number | null;
  /** Which way is progress; "none" keeps the change grey. */
  goodDirection: "up" | "down" | "none";
  periodLabel: string;
};

/** Big latest value, then "+2.1% · Last 30 days" with the change colored. */
export default function TrendSummary({
  value,
  unit,
  formatValue = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)),
  trend,
  goodDirection,
  periodLabel,
}: Props) {
  const rounded = trend == null ? null : round1(trend);
  const good =
    rounded == null || rounded === 0 || goodDirection === "none"
      ? null
      : (rounded > 0) === (goodDirection === "up");

  return (
    <View>
      {value != null && <Stat value={formatValue(value)} unit={unit} />}
      <Text variant="subhead" tone="textSecondary">
        {rounded != null && (
          <Text
            variant="subhead"
            numeric
            tone={good == null ? "textSecondary" : good ? "success" : "danger"}
            style={styles.trend}
          >
            {rounded > 0 ? "+" : ""}
            {rounded.toFixed(1)}%{" · "}
          </Text>
        )}
        {periodLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  trend: {
    fontWeight: "600",
  },
});
