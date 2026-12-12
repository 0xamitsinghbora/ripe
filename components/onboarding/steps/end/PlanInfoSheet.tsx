import React from "react";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import { CircleQuestionMarkIcon } from "lucide-react-native";
import Text from "@/components/ui/Text";
import { View, Linking } from "react-native";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { getUserLocaleInfo } from "@/lib/units/localization";

/** The national guidelines the calorie floors are checked against. */
const GUIDELINES = {
  india: {
    // ICMR-National Institute of Nutrition, Dietary Guidelines for Indians, 2024.
    url: "https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI07052024P.pdf",
    name: "ICMR-NIN Dietary Guidelines for Indians (2024)",
  },
  default: {
    url: "https://www.dietaryguidelines.gov/sites/default/files/2020-12/Dietary_Guidelines_for_Americans_2020-2025.pdf",
    name: "Dietary Guidelines for Americans (2020-2025)",
  },
};

type Props = {
  /** The user's country code; India cites the Indian guidelines. */
  country?: string;
};

export default function PlanInfoSheet({ country }: Props) {
  const getColor = useLegacyColor();
  const { t } = useTranslation();
  const guidelines = getUserLocaleInfo(country).isIndianRegion ? GUIDELINES.india : GUIDELINES.default;
  return (
    <BottomSheet
      Trigger={
        <Button accessibilityLabel={t("planInfo.howItWorks")}
          variant="base"
          size="base"
          style={{ position: "absolute", right: 0 }}
          hitSlop={100}
        >
          <CircleQuestionMarkIcon size={20} color={getColor("textSecondary")} />
        </Button>
      }
    >
      <View style={{ gap: 32 }}>
        <View style={{ gap: 8 }}>
          <Text variant="body" weight="600">
            {t("planInfo.disclaimerTitle")}
          </Text>
          <Text variant="subhead">
            {t("planInfo.disclaimer")}
          </Text>
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="body" weight="600">
            {t("planInfo.methodTitle")}
          </Text>
          <View style={{ gap: 8 }}>
            <Text variant="subhead">
              &bull;{" "}
              <Text variant="subhead" weight="600">
                {t("planInfo.bmr")}
              </Text>{" "}
              {t("planInfo.bmrText")}{" "}
              <Text variant="subhead"
                style={{ textDecorationLine: "underline" }}
                onPress={() =>
                  void Linking.openURL(
                    "https://pubmed.ncbi.nlm.nih.gov/2305711/"
                  )
                }
              >
                (Mifflin et al., 1990)
              </Text>
              .
            </Text>
            <Text variant="subhead">
              &bull;{" "}
              <Text variant="subhead" weight="600">
                {t("planInfo.energy")}
              </Text>{" "}
              {t("planInfo.energyText")}{" "}
              <Text variant="subhead"
                style={{ textDecorationLine: "underline" }}
                onPress={() =>
                  void Linking.openURL(
                    "https://pubmed.ncbi.nlm.nih.gov/21681120/"
                  )
                }
              >
                (Ainsworth et al., 2011)
              </Text>
              .
            </Text>
            <Text variant="subhead">
              &bull;{" "}
              <Text variant="subhead" weight="600">
                {t("planInfo.safety")}
              </Text>{" "}
              {t("planInfo.safetyText")}{" "}
              <Text variant="subhead"
                style={{ textDecorationLine: "underline" }}
                onPress={() => void Linking.openURL(guidelines.url)}
              >
                {guidelines.name}
              </Text>
              .
            </Text>
          </View>
        </View>
      </View>
    </BottomSheet>
  );
}
