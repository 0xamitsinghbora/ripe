import { StyleSheet, View } from "react-native";
import Choice from "@/components/ui/Choice";
import { space } from "@/lib/ui/tokens";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import { SKIN_CONCERNS, type SkinConcern } from "@/shared/domain";
import { SKIN_CONCERN_COPY } from "@/shared/skin/skinFood";

type Props = {
  /** `undefined` when skipped/unanswered; `[]` when "None" is picked. */
  value: readonly SkinConcern[] | undefined;
  onChange: (next: SkinConcern[]) => void;
  /** Optional handler for "None" (used in onboarding to clear and advance). */
  onNone?: () => void;
};

/** Multi-select list of skin concerns plus "None", reused across onboarding and settings. */
export default function SkinConcernPicker({ value, onChange, onNone }: Props) {
  const selected = value ?? [];

  return (
    <View style={styles.list}>
      <Choice
        multi
        title="None"
        selected={value !== undefined && selected.length === 0}
        onPress={() => {
          onChange([]);
          onNone?.();
        }}
      />
      {SKIN_CONCERNS.map((concern) => (
        <Choice
          key={concern}
          multi
          title={SKIN_CONCERN_COPY[concern].label}
          subtitle={SKIN_CONCERN_COPY[concern].subtitle}
          selected={selected.includes(concern)}
          onPress={() => {
            onChange(toggleInOrder(SKIN_CONCERNS, value, concern));
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
});
