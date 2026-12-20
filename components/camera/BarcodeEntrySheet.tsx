import { useState } from "react";
import { StyleSheet } from "react-native";
import Button from "@/components/ui/Button";
import ModalHeader from "@/components/ui/ModalHeader";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { cleanBarcodeNumber } from "@/lib/food/barcodeNumber";
import { space } from "@/lib/ui/tokens";

type Props = { visible: boolean; onClose: () => void; onSubmit: (barcode: string) => void };

/** For a barcode the camera won't read (creased pack, glare, bad light): type the digits under it. */
export default function BarcodeEntrySheet({ visible, onClose, onSubmit }: Props) {
  const [text, setText] = useState("");
  const [isInvalid, setIsInvalid] = useState(false);

  const close = () => {
    setText("");
    setIsInvalid(false);
    onClose();
  };
  const submit = () => {
    const barcode = cleanBarcodeNumber(text);
    if (barcode) onSubmit(barcode);
    else setIsInvalid(true);
  };

  return (
    <ModalSheet visible={visible} onClose={close} style={styles.sheet}>
      <ModalHeader title="Type the barcode" onClose={close} />
      <TextInput
        autoFocus
        value={text}
        onChangeText={(value) => {
          setText(value);
          setIsInvalid(false);
        }}
        onSubmitEditing={submit}
        keyboardType="number-pad"
        returnKeyType="search"
        maxLength={16}
        placeholder="8901234567890"
        accessibilityLabel="Barcode number"
      />
      <Text variant="caption" tone={isInvalid ? "danger" : "textSecondary"} accessibilityLiveRegion="polite">
        {isInvalid ? "That number doesn't look right. Check the digits." : "The 8, 12 or 13 digits under the barcode."}
      </Text>
      <Button size="lg" onPress={submit}>
        Find product
      </Button>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({ sheet: { gap: space.md } });
