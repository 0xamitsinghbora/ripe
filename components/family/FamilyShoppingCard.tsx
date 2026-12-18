import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { Share2Icon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { formatAmount } from "@/lib/food/formatAmount";
import { familyShoppingText, prepFoodName, type PrepDay } from "@/lib/family/familyPrepView";
import { loadFamilyShopping } from "@/lib/family/useFamilyPrep";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Item = { name: string; totalGrams: number };
type State = { status: "idle" } | { status: "loading" } | { status: "ready"; items: Item[] } | { status: "error"; message: string };

type Props = { days: readonly PrepDay[] };

/** One shopping list for everyone's planned meals over the next days. */
export default function FamilyShoppingCard({ days }: Props) {
  const { color } = useColors();
  const [state, setState] = useState<State>({ status: "idle" });

  const load = async () => {
    setState({ status: "loading" });
    try {
      setState({ status: "ready", items: await loadFamilyShopping(days.map((d) => d.key)) });
    } catch (error) {
      setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
    }
  };

  if (state.status === "idle" || state.status === "loading") {
    return (
      <Button variant="secondary" disabled={state.status === "loading"} onPress={() => void load()}>
        {state.status === "loading" ? "Making the list…" : `Shopping list for ${days.length} days`}
      </Button>
    );
  }

  if (state.status === "error") {
    return <ErrorBanner message={state.message} actionLabel="Try again" onAction={() => void load()} />;
  }

  return (
    <Surface padding="lg" style={styles.card}>
      <Text variant="headline">{`Shopping for ${days.length} days`}</Text>
      {state.items.length === 0 ? (
        <Text tone="textSecondary">Nothing to buy yet: no one has planned meals for these days.</Text>
      ) : (
        <View>
          {state.items.map((item, i) => (
            <View
              key={item.name}
              style={[styles.row, i > 0 ? { borderTopColor: color("border"), ...styles.divided } : null]}
            >
              <Text style={styles.name}>{prepFoodName(item.name)}</Text>
              <Text tone="textSecondary">{formatAmount(item.name, item.totalGrams)}</Text>
            </View>
          ))}
        </View>
      )}
      {state.items.length > 0 ? (
        <Button
          variant="secondary"
          icon={<Share2Icon size={16} color={color("text")} />}
          onPress={() => void Share.share({ message: familyShoppingText(state.items, days.length) })}
        >
          Share list
        </Button>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    paddingVertical: space.sm,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  name: {
    flex: 1,
    minWidth: 0,
  },
});
