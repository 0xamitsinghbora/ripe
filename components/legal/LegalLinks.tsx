import { Fragment, useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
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
        {pages.map((name, i) => (
          <Fragment key={name}>
            {i > 0 ? (
              <Text variant="caption" tone="textTertiary" accessibilityElementsHidden importantForAccessibility="no">
                ·
              </Text>
            ) : null}
            <Button
              variant="text"
              size="sm"
              onPress={() => {
                setPage(name);
              }}
            >
              {LEGAL_TITLES[name]}
            </Button>
          </Fragment>
        ))}
      </View>
      <LegalModal page={page} onChange={setPage} />
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { textAlign: "center" },
  links: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: space.sm },
});
