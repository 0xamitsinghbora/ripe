import { StyleSheet, View } from "react-native";
import { CheckIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import useColors from "@/lib/ui/useColors";
import {
  useTranslation,
  SUPPORTED_LANGUAGES,
  type LanguagePreference,
} from "@/lib/i18n";

export default function LanguageScreen() {
  const { scrollY, onScroll } = useScrollY();
  const { color } = useColors();
  const {
    t,
    preference,
    setLanguage,
    systemLanguage,
    supportedLanguages,
  } = useTranslation();

  const handleSelect = (value: LanguagePreference, displayName: string) => {
    setLanguage(value);
    Toast.show({
      text: displayName,
      variant: "success",
    });
  };

  const detectedMeta = SUPPORTED_LANGUAGES[systemLanguage] ?? SUPPORTED_LANGUAGES.en;

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={t("settings.language")} />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          title={t("settings.language")}
          description={t("settings.languageSubtitle")}
        />

        <View style={styles.options}>
          {/* System Default Option */}
          <Button
            variant="base"
            size="base"
            onPress={() => {
              handleSelect("system", t("settings.systemDefault"));
            }}
          >
            <Card style={styles.card}>
              <View style={styles.cardText}>
                <Text weight="600">{t("settings.systemDefault")}</Text>
                <Text size="14" color={color("mutedForeground")}>
                  {detectedMeta.flag} {detectedMeta.nativeName} ({detectedMeta.name})
                </Text>
              </View>
              {preference === "system" && (
                <CheckIcon size={20} color={color("primary")} />
              )}
            </Card>
          </Button>

          {/* Explicit Languages */}
          {supportedLanguages.map((lang) => {
            const isSelected = preference === lang.code;
            return (
              <Button
                key={`lang-${lang.code}`}
                variant="base"
                size="base"
                onPress={() => {
                  handleSelect(lang.code, lang.nativeName);
                }}
              >
                <Card style={styles.card}>
                  <View style={styles.cardText}>
                    <Text weight="600">
                      {lang.flag}  {lang.nativeName}
                    </Text>
                    <Text size="14" color={color("mutedForeground")}>
                      {lang.name}
                    </Text>
                  </View>
                  {isSelected && (
                    <CheckIcon size={20} color={color("primary")} />
                  )}
                </Card>
              </Button>
            );
          })}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: 8,
    paddingBottom: 24,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    gap: 16,
  },
  cardText: {
    gap: 2,
  },
});
