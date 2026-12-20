import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import FullScreenModal from "@/components/ui/FullScreenModal";
import ModalHeader from "@/components/ui/ModalHeader";
import Text from "@/components/ui/Text";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { LEGAL_DRAFT_NOTE, LEGAL_TITLES, legalBlocks, type LegalPage } from "@/shared/legal";
import LegalText from "./LegalText";

type Props = {
  /** The page to show; null when closed. */
  page: LegalPage | null;
  onChange: (page: LegalPage | null) => void;
};

/** Privacy, Terms or Help over any screen, onboarding included. Part of the app, so it works offline. */
export default function LegalModal({ page, onChange }: Props) {
  const { color } = useColors();
  // Kept while the modal slides away, so the page doesn't change on its way out.
  const [shown, setShown] = useState<LegalPage>(page ?? "privacy");
  if (page !== null && page !== shown) setShown(page);

  const close = () => {
    onChange(null);
  };

  return (
    <FullScreenModal modalVisible={page !== null} setModalVisible={close}>
      <View style={[styles.screen, { backgroundColor: color("bg") }]}>
        <View style={styles.header}>
          <ModalHeader title={LEGAL_TITLES[shown]} onClose={close} />
        </View>
        {/* The key: another page starts at its top. */}
        <ScrollView key={shown} contentContainerStyle={styles.content}>
          {LEGAL_DRAFT_NOTE ? (
            <Text variant="caption" tone="textSecondary">
              {LEGAL_DRAFT_NOTE}
            </Text>
          ) : null}
          <LegalText blocks={legalBlocks(shown)} onOpenPage={onChange} />
        </ScrollView>
      </View>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: gutter },
  content: { paddingHorizontal: gutter, paddingTop: space.sm, paddingBottom: space["4xl"], gap: space.md },
});
