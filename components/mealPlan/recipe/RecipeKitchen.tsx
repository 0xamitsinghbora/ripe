import { useState } from "react";
import { StyleSheet, View } from "react-native";
import AppliancePicker from "@/components/mealPlan/AppliancePicker";
import { APPLIANCE_LABELS } from "@/components/mealPlan/planOptions";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { space } from "@/lib/ui/tokens";
import type { KitchenAppliance } from "@/shared/domain";

/** The tools the recipe is written for. Changing them writes it again. */
export default function RecipeKitchen() {
  const { data } = useProfile();
  const saved = data?.kitchenAppliances ?? [];
  const [draft, setDraft] = useState<KitchenAppliance[] | null>(null);
  // Keeps the picks on screen while the sheet slides away.
  const [last, setLast] = useState<KitchenAppliance[]>(saved);
  const close = () => {
    setDraft(null);
  };
  const edit = (next: KitchenAppliance[]) => {
    setDraft(next);
    setLast(next);
  };

  return (
    <>
      <ListSection title="Your kitchen">
        <ListRow
          title="Written for what you have"
          subtitle={saved.length > 0 ? saved.map((item) => APPLIANCE_LABELS[item]).join(", ") : "Gas stove, pressure cooker, mixer"}
          onPress={() => {
            edit(saved);
          }}
        />
      </ListSection>
      <ModalSheet visible={draft !== null} onClose={close}>
        <Text variant="title2" weight="800" accessibilityRole="header">
          What can you cook with?
        </Text>
        <AppliancePicker value={draft ?? last} onChange={edit} />
        <View style={styles.button}>
          <Button
            size="lg"
            onPress={() => {
              if (data && draft) updateProfileData({ ...data, kitchenAppliances: draft });
              close();
            }}
          >
            Update recipe
          </Button>
        </View>
      </ModalSheet>
    </>
  );
}

const styles = StyleSheet.create({ button: { paddingTop: space.sm } });
