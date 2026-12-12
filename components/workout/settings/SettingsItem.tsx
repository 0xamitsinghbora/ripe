import { StyleSheet } from "react-native";
import Text from "../ui/Text";
import getColor from "@/lib/ui/getColor";
import Button from "../ui/Button";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { radius } from "@/lib/ui/tokens";

export type SettingsItemProps = {
  text: string;
  onPress?: () => void;
  isLast?: boolean;
  isFirst?: boolean;
}

export default function SettingsItem({
  text,
  onPress,
  isFirst,
  isLast,
}: SettingsItemProps) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Button
      variant="ghost"
      containerStyle={[
        styles.container,
        isFirst && styles.containerFirst,
        isLast && styles.containerLast,
      ]}
      pressableStyle={styles.pressable}
      onPress={onPress}
    >
      <Text>{text}</Text>
    </Button>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    borderRadius: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: getColor("border"),
  },
  pressable: {
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "flex-start",
  },
  containerFirst: {
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
  },
  containerLast: {
    borderBottomLeftRadius: radius.sm,
    borderBottomRightRadius: radius.sm,
    borderBottomWidth: 0,
  },
});
