import { PlusIcon, Trash2Icon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalHeader from "@/components/ui/ModalHeader";
import ModalSheet from "@/components/ui/ModalSheet";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  rampStatusFor,
  type SkinOwnedProduct,
  type SkinStepKind,
} from "@/shared/skin/skinRoutine";

type Props = {
  ownedProducts: readonly SkinOwnedProduct[];
  onAdd: (input: { stepKind: SkinStepKind; label: string; activeKey?: string }) => void;
  onRemove: (stepKind: SkinStepKind) => void;
};

const STEP_OPTIONS: readonly { kind: SkinStepKind; label: string }[] = [
  { kind: "cleanser", label: "Cleanser" },
  { kind: "treatment", label: "Treatment" },
  { kind: "moisturiser", label: "Moisturiser" },
  { kind: "sunscreen", label: "Sunscreen" },
];

const ACTIVE_OPTIONS: readonly { key: string; label: string }[] = [
  { key: "", label: "None / gentle" },
  { key: "niacinamide", label: "Niacinamide" },
  { key: "azelaic_acid", label: "Azelaic acid" },
  { key: "salicylic_acid", label: "Salicylic acid" },
  { key: "benzoyl_peroxide", label: "Benzoyl peroxide" },
  { key: "vitamin_c", label: "Vitamin C" },
  { key: "retinoid", label: "Retinol / retinoid" },
];

const STEP_LABEL: Record<SkinStepKind, string> = {
  cleanser: "Cleanser",
  treatment: "Treatment",
  moisturiser: "Moisturiser",
  sunscreen: "Sunscreen",
};

/**
 * Tracks products the user already owns and surfaces their 2-week safe ramp /
 * patch-test window so new actives aren't stacked too quickly.
 */
export default function SkinOwnedProductsCard({ ownedProducts, onAdd, onRemove }: Props) {
  const { color } = useColors();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [stepKind, setStepKind] = useState<SkinStepKind>("treatment");
  const [label, setLabel] = useState("");
  const [activeKey, setActiveKey] = useState("");

  const handleSave = () => {
    const trimmed = label.trim();
    if (!trimmed) return;
    onAdd({
      stepKind,
      label: trimmed,
      ...(activeKey ? { activeKey } : {}),
    });
    setLabel("");
    setActiveKey("");
    setSheetOpen(false);
  };

  return (
    <View style={styles.stack}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="headline" weight="700">
            Products you use
          </Text>
          <Text variant="caption" tone="textSecondary">
            Log what you already own to track the 2-week patch-test ramp.
          </Text>
        </View>
        <Chip
          compact
          label="Add"
          icon={<PlusIcon size={14} color={color("text")} />}
          accessibilityRole="button"
          accessibilityLabel="Add owned skin product"
          onPress={() => {
            setSheetOpen(true);
          }}
        />
      </View>

      {ownedProducts.length > 0 ? (
        ownedProducts.map((product) => {
          const ramp = rampStatusFor(product.startedAt);
          return (
            <Surface key={product.id} padding="md" style={styles.item}>
              <View style={styles.itemRow}>
                <View style={styles.flex}>
                  <Text variant="caption" weight="700" tone="textSecondary">
                    {STEP_LABEL[product.stepKind].toUpperCase()}
                  </Text>
                  <Text variant="subhead" weight="600">
                    {product.label}
                  </Text>
                  <Text
                    variant="caption"
                    tone={ramp.phase === "settled" ? "textTertiary" : "textSecondary"}
                  >
                    {ramp.message}
                  </Text>
                </View>
                <Chip
                  compact
                  label="Remove"
                  icon={<Trash2Icon size={14} color={color("danger")} />}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${product.label}`}
                  onPress={() => {
                    onRemove(product.stepKind);
                  }}
                />
              </View>
            </Surface>
          );
        })
      ) : null}

      <ModalSheet
        visible={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
        }}
        style={styles.sheet}
      >
        <ModalHeader
          title="Add a product you own"
          onClose={() => {
            setSheetOpen(false);
          }}
        />
        <View style={styles.group}>
          <Text variant="caption" weight="700" tone="textSecondary">
            STEP
          </Text>
          <View style={styles.chips}>
            {STEP_OPTIONS.map((option) => (
              <Chip
                key={option.kind}
                compact
                label={option.label}
                selected={stepKind === option.kind}
                accessibilityRole="radio"
                onPress={() => {
                  setStepKind(option.kind);
                }}
              />
            ))}
          </View>
        </View>
        <TextInput
          label="Product name"
          value={label}
          onChangeText={setLabel}
          placeholder="e.g. Gentle gel cleanser"
          maxLength={60}
        />
        <View style={styles.group}>
          <Text variant="caption" weight="700" tone="textSecondary">
            MAIN ACTIVE (OPTIONAL)
          </Text>
          <View style={styles.chips}>
            {ACTIVE_OPTIONS.map((option) => (
              <Chip
                key={option.label}
                compact
                label={option.label}
                selected={activeKey === option.key}
                accessibilityRole="radio"
                onPress={() => {
                  setActiveKey(option.key);
                }}
              />
            ))}
          </View>
        </View>
        <Button onPress={handleSave} disabled={label.trim().length === 0}>
          Save product
        </Button>
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  header: { flexDirection: "row", alignItems: "center", gap: space.md },
  item: { gap: space.xs },
  itemRow: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  sheet: { gap: space.md },
  group: { gap: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
});
