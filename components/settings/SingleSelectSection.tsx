import { StyleSheet, View } from "react-native";
import { CheckIcon } from "lucide-react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export type SingleSelectOption<T extends string> = {
  id: T;
  title: string;
  subtitle?: string;
};

type Props<T extends string> = {
  title?: string;
  footer?: string;
  options: readonly SingleSelectOption<T>[];
  selected: T;
  onSelect: (id: T) => void;
};

/** A grouped list where exactly one row is checked (settings pattern: theme, units, week start…). */
export default function SingleSelectSection<T extends string>({ title, footer, options, selected, onSelect }: Props<T>) {
  const { color } = useColors();
  return (
    <ListSection title={title} footer={footer}>
      {options.map((option) => (
        <ListRow
          key={option.id}
          title={option.title}
          subtitle={option.subtitle}
          chevron={false}
          trailing={
            option.id === selected ? (
              <View style={[styles.checkPill, { backgroundColor: color("accent", 0.16) }]}>
                <CheckIcon size={16} strokeWidth={2.5} color={color("accent")} />
              </View>
            ) : undefined
          }
          onPress={() => {
            if (option.id !== selected) haptic.selection();
            onSelect(option.id);
          }}
        />
      ))}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  checkPill: {
    width: space["2xl"] + space.xs,
    height: space["2xl"] + space.xs,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
});
