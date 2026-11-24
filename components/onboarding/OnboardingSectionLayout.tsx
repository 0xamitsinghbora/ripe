import RTLMirror from "@/components/ui/RTLMirror";
import { StyleSheet, View } from "react-native";
import Button from "../ui/Button";
import { ArrowLeftIcon } from "lucide-react-native";
import { ScreenFooter } from "../ui/screen/ScreenFooter";
import SafeArea from "../ui/SafeArea";
import { useTranslation } from "@/lib/i18n";

type Props = {
  children: React.ReactNode;
  onNext: () => void;
  onBack: () => void;
  isNextDisabled?: boolean;
  nextButtonText?: string;
  hideBack?: boolean;
};

export default function OnboardingSectionLayout({
  children,
  onNext,
  onBack,
  isNextDisabled = false,
  nextButtonText,
  hideBack = false,
}: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <SafeArea edges={[]}>{children}</SafeArea>
      <ScreenFooter style={{ boxShadow: [] }}>
        {!hideBack && (
          <Button accessibilityLabel={t("common.back")}
            variant="secondary"
            size="md"
            style={styles.backButton}
            onPress={onBack}
          >
            <RTLMirror><ArrowLeftIcon /></RTLMirror>
          </Button>
        )}
        <Button
          variant="primary"
          size="md"
          style={styles.nextButton}
          onPress={onNext}
          disabled={isNextDisabled}
        >
          {nextButtonText ?? t("common.next")}
        </Button>
      </ScreenFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backButton: {
    aspectRatio: 1,
  },
  nextButton: {
    flex: 1,
  },
});
