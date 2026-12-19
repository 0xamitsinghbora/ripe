import { ActivityIndicator } from "react-native";
import ErrorBanner from "@/components/ui/ErrorBanner";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import Switch from "@/components/ui/Switch";
import Title from "@/components/ui/Title";
import type useFastingMode from "@/lib/mealPlan/useFastingMode";
import useColors from "@/lib/ui/useColors";

type Props = { visible: boolean; onClose: () => void; fasting: ReturnType<typeof useFastingMode> };

/** Fast today, or through Navratri; the plan serves fasting foods on those days. */
export default function DietFastingSheet({ visible, onClose, fasting }: Props) {
  const { color } = useColors();
  const toggle = (kind: "fasting" | "navratri", label: string, value: boolean) =>
    fasting.isMaking ? (
      <ActivityIndicator color={color("text")} />
    ) : (
      <Switch value={value} onValueChange={(on) => void fasting.set(kind, on)} accessibilityLabel={label} />
    );
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <Title variant="title2">Fasting</Title>
      <ListSection>
        <ListRow
          title="Fasting today"
          subtitle={fasting.isMaking ? "Making your fasting meals…" : "Fasting foods only: no grains, pulses, onion or garlic"}
          trailing={toggle("fasting", "Fasting today", fasting.isFasting)}
        />
        <ListRow
          title="Navratri, 9 days"
          subtitle="Fasting meals for nine days, then back to your usual plan"
          trailing={toggle("navratri", "Navratri, 9 days", fasting.isNavratri)}
        />
      </ListSection>
      <FastingError fasting={fasting} />
    </ModalSheet>
  );
}

export function FastingError({ fasting }: Pick<Props, "fasting">) {
  if (!fasting.failed) return null;
  return (
    <ErrorBanner
      message="Couldn't make fasting meals. Check your connection and try again."
      actionLabel="Try again"
      onAction={fasting.retry}
      onDismiss={fasting.dismiss}
    />
  );
}
