import { CameraIcon, ImageIcon, MicIcon, PencilIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ListSection from "@/components/ui/ListSection";
import ModalHeader from "@/components/ui/ModalHeader";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import Title from "@/components/ui/Title";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  /** The phone will still show its question; otherwise only its settings help. */
  canAsk: boolean;
  onAllow: () => void;
  onType: () => void;
  onSay: () => void;
  onUpload: () => void;
  onClose: () => void;
};

/** DT-15: no camera. What it's for, how to allow it, and three ways on without it. */
export default function CameraDenied({ canAsk, onAllow, onType, onSay, onUpload, onClose }: Props) {
  const { color } = useColors();
  return (
    <ScreenMain edges={["top", "left", "right"]}>
      <ModalHeader title="Snap a meal" onClose={onClose} />
      <ScreenMainScrollView safeAreaProps={{ edges: ["bottom"] }}>
        <View style={styles.stack}>
          <View style={[styles.icon, { backgroundColor: color("fill") }]}>
            <CameraIcon size={32} color={color("textSecondary")} />
          </View>
          <Title size="question" accessibilityRole="header">
            Camera is off for Ripe
          </Title>
          <Text tone="textSecondary">
            Ripe uses it only when you snap a plate or a barcode. Photos stay private.
          </Text>
          <Button size="lg" variant={canAsk ? "primary" : "secondary"} onPress={onAllow}>
            {canAsk ? "Allow camera" : "Open Ripe's camera setting"}
          </Button>
          <View style={styles.other}>
            <Text variant="title2" accessibilityRole="header">
              Log it another way
            </Text>
            <ListSection>
              <TileRow
                family="neutral"
                icon={PencilIcon}
                title="Type it"
                subtitle={'"2 rotis and dal" is enough'}
                onPress={onType}
              />
              <TileRow family="neutral" icon={MicIcon} title="Say it" subtitle="Handy while you cook" onPress={onSay} />
              <TileRow
                family="neutral"
                icon={ImageIcon}
                title="Pick from gallery"
                subtitle="Use a photo you took"
                onPress={onUpload}
              />
            </ListSection>
          </View>
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg, paddingTop: space["3xl"] },
  icon: { width: 72, height: 72, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  other: { gap: space.sm, paddingTop: space.sm },
});
