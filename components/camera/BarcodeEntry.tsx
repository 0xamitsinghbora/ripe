import { useState } from "react";
import { TextInput as RNTextInput, StyleSheet, View } from "react-native";
import { KeyboardIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { cleanBarcodeNumber } from "@/lib/food/barcodeNumber";
import { useTranslation } from "@/lib/i18n";
import { radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = { onSubmit: (barcode: string) => void };

/**
 * For a barcode the camera won't read (creased pack, glare, bad light): type
 * the digits under it (ISS-034). Sits at the top so the keyboard never covers it.
 */
export default function BarcodeEntry({ onSubmit }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);

  if (!open) {
    return (
      <PressableScale
        style={[styles.pill, { backgroundColor: color("black", 0.45) }]}
        onPress={() => {
          setOpen(true);
        }}
        accessibilityRole="button"
      >
        <KeyboardIcon color={color("white")} size={16} />
        <Text variant="subhead" color={color("white")} style={styles.bold}>
          {t("camera.typeBarcode")}
        </Text>
      </PressableScale>
    );
  }

  const submit = () => {
    const barcode = cleanBarcodeNumber(text);
    if (!barcode) {
      setInvalid(true);
      return;
    }
    onSubmit(barcode);
  };

  return (
    <View style={[styles.panel, { backgroundColor: color("black", 0.7) }]}>
      <View style={styles.row}>
        <RNTextInput
          autoFocus
          value={text}
          onChangeText={(value) => {
            setText(value);
            setInvalid(false);
          }}
          onSubmitEditing={submit}
          keyboardType="number-pad"
          returnKeyType="search"
          maxLength={16}
          placeholder={t("camera.barcodePlaceholder")}
          placeholderTextColor={color("white", 0.5)}
          accessibilityLabel={t("camera.typeBarcode")}
          style={[styles.input, { color: color("white"), borderColor: invalid ? color("danger") : color("white", 0.3) }]}
        />
        <PressableScale
          style={[styles.go, { backgroundColor: color("white") }]}
          onPress={submit}
          accessibilityRole="button"
        >
          <Text variant="subhead" color={color("black")} style={styles.bold}>
            {t("camera.findBarcode")}
          </Text>
        </PressableScale>
      </View>
      <Text variant="caption" color={color("white", 0.8)} accessibilityLiveRegion="polite">
        {invalid ? t("camera.barcodeInvalid") : t("camera.barcodeTypeHint")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    height: 40,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    marginTop: space.md,
  },
  bold: {
    fontWeight: "600",
  },
  panel: {
    marginHorizontal: space.lg,
    marginTop: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    gap: space.sm,
  },
  input: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: typeScale.headline.fontSize,
    letterSpacing: 1,
  },
  go: {
    height: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
