import React from "react";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import { CircleQuestionMarkIcon } from "lucide-react-native";
import Text from "@/components/ui/Text";
import { View, Linking } from "react-native";
import useLegacyColor from "@/lib/ui/useLegacyColor";

export default function PlanInfoSheet() {
  const getColor = useLegacyColor();
  return (
    <BottomSheet
      Trigger={
        <Button accessibilityLabel="How this plan works"
          variant="base"
          size="base"
          style={{ position: "absolute", right: 0 }}
          hitSlop={100}
        >
          <CircleQuestionMarkIcon size={22} color={getColor("foreground")} />
        </Button>
      }
    >
      <View style={{ gap: 32 }}>
        <View style={{ gap: 8 }}>
          <Text size="16" weight="600">
            Medical Disclaimer
          </Text>
          <Text size="14">
            This app provides estimates for informational purposes and is not a
            substitute for professional medical advice. Always consult a doctor
            before making changes to your diet or physical activity.
          </Text>
        </View>
        <View style={{ gap: 8 }}>
          <Text size="16" weight="600">
            Methodology and Sources
          </Text>
          <View style={{ gap: 8 }}>
            <Text size="14">
              &bull;{" "}
              <Text size="14" weight="600">
                Basal Metabolic Rate (BMR):
              </Text>{" "}
              Calculated using the Mifflin-St Jeor equation.{" "}
              <Text
                size="14"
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
            <Text size="14">
              &bull;{" "}
              <Text size="14" weight="600">
                Energy Expenditure:
              </Text>{" "}
              Estimated using the Compendium of Physical Activities.{" "}
              <Text
                size="14"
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
            <Text size="14">
              &bull;{" "}
              <Text size="14" weight="600">
                Safety:
              </Text>{" "}
              Minimum calorie limits are based on the{" "}
              <Text
                size="14"
                style={{ textDecorationLine: "underline" }}
                onPress={() =>
                  void Linking.openURL(
                    "https://www.dietaryguidelines.gov/sites/default/files/2020-12/Dietary_Guidelines_for_Americans_2020-2025.pdf"
                  )
                }
              >
                Dietary Guidelines for Americans (2020-2025)
              </Text>
              .
            </Text>
          </View>
        </View>
      </View>
    </BottomSheet>
  );
}
