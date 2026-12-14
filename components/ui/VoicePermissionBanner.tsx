import React from "react";
import { StyleSheet, View } from "react-native";
import { MicOffIcon, SettingsIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  visible: boolean;
  message: string;
  actionLabel: string;
  onOpenSettings: () => void;
};

/** Inline mic-permission prompt with an OS App Settings deep-link button. */
export default function VoicePermissionBanner({
  visible,
  message,
  actionLabel,
  onOpenSettings,
}: Props) {
  const { color } = useColors();
  if (!visible) return null;

  return (
    <Surface style={[styles.card, { backgroundColor: color("warning", 0.12) }]}>
      <View style={styles.row}>
        <MicOffIcon size={16} color={color("warning")} />
        <Text variant="caption" weight="600" color={color("warning")} style={styles.text}>
          {message}
        </Text>
      </View>
      <Button size="sm" variant="secondary" onPress={onOpenSettings}>
        <View style={styles.btnInner}>
          <SettingsIcon size={14} color={color("text")} />
          <Text variant="caption" weight="600">
            {actionLabel}
          </Text>
        </View>
      </Button>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  text: {
    flex: 1,
  },
  btnInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
});
