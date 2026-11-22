import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { CheckIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Text from "@/components/ui/Text";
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
import { useTheme } from "@/context/ThemeContext";

type ThemePreference = "system" | "light" | "dark";

const OPTIONS: { value: ThemePreference; label: string; description: string }[] =
  [
    { value: "system", label: "System", description: "Follow device setting" },
    { value: "light", label: "Light", description: "Always light" },
    { value: "dark", label: "Dark", description: "Always dark" },
  ];

export default function ThemeScreen() {
  const router = useRouter();
  const { scrollY, onScroll } = useScrollY();
  const { color } = useColors();
  const { preference, setPreference } = useTheme();

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title="Appearance" />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          title="Appearance"
          description="Choose how the app looks. System uses your device's light or dark setting."
        />

        <View style={styles.options}>
          {OPTIONS.map((option) => {
            const isSelected = option.value === preference;
            return (
              <Button
                key={`theme-${option.value}`}
                variant="base"
                size="base"
                onPress={() => {
                  setPreference(option.value);
                }}
              >
                <Card style={styles.card}>
                  <View style={styles.cardText}>
                    <Text weight="600">{option.label}</Text>
                    <Text size="14" color={color("mutedForeground")}>
                      {option.description}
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
