import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Text from "@/components/ui/Text";
import { LEGAL_TITLES, type LegalPage } from "@/shared/legal";
import LegalModal from "./LegalModal";

type Props = { lead?: string; pages: readonly LegalPage[] };

/** "By continuing you agree to the" and the pages it names, each with room to tap. */
export default function LegalLinks({ lead, pages }: Props) {
  const [page, setPage] = useState<LegalPage | null>(null);
  return (
    <View>
      {lead ? (
        <Text variant="caption" tone="textSecondary" style={styles.lead}>
          {lead}
        </Text>
      ) : null}
      <View style={styles.links}>
        {pages.map((name) => (
          <Button
            key={name}
            variant="text"
            size="sm"
            onPress={() => {
              setPage(name);
            }}
          >
            {LEGAL_TITLES[name]}
          </Button>
        ))}
      </View>
      <LegalModal page={page} onChange={setPage} />
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { textAlign: "center" },
  links: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
});
