import { useState } from "react";
import { PixelRatio, StyleSheet, View } from "react-native";
import ThemePreview from "@/components/settings/ThemePreview";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Switch from "@/components/ui/Switch";
import { useTheme } from "@/context/ThemeContext";
import { getHapticsEnabled, setHapticsEnabled } from "@/lib/db/repositories/settingsRepository";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";

const LOOKS = [
  { id: "light", label: "Light", schemes: ["light"] },
  { id: "dark", label: "Dark", schemes: ["dark"] },
  { id: "system", label: "Match phone", schemes: ["light", "dark"] },
] as const;

/** YU-10: pictures of the app in each look, so the choice needs no reading. */
export default function ThemeScreen() {
  const { preference, setPreference } = useTheme();
  const [hasHaptics, setHasHaptics] = useState(getHapticsEnabled);

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <View style={styles.looks} accessibilityRole="radiogroup">
            {LOOKS.map((look) => (
              <ThemePreview
                key={look.id}
                label={look.label}
                schemes={look.schemes}
                selected={preference === look.id}
                onPress={() => {
                  setPreference(look.id);
                }}
              />
            ))}
          </View>
          <ListSection>
            <ListRow
              title="Larger text"
              subtitle="Follows your phone setting"
              value={`${Math.round(PixelRatio.getFontScale() * 100)}%`}
            />
            <ListRow
              title="Haptics"
              subtitle="A light tap when you log"
              trailing={
                <Switch
                  value={hasHaptics}
                  accessibilityLabel="Haptics"
                  onValueChange={(on) => {
                    setHapticsEnabled(on);
                    setHasHaptics(on);
                    if (on) haptic.light();
                  }}
                />
              }
            />
          </ListSection>
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  looks: { flexDirection: "row", gap: space.md },
});
