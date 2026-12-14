import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import FullScreenModal from "@/components/ui/FullScreenModal";
import TextInput, { type TextInputHandle } from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { useWeighIns } from "@/lib/db/hooks";
import { addWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import { space } from "@/lib/ui/tokens";
import { weightInUnit, weightToKg } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { parseLocaleFloat } from "@/shared/math";

type Props = {
  visible: boolean;
  setVisible: (visible: boolean) => void;
};

/** Logs today's weight into the same log the workout screens use. */
export default function LogWeightModal({ visible, setVisible }: Props) {
  const [bodyweight, setBodyweight] = useState("");
  const inputRef = useRef<TextInputHandle>(null);
  const unit = useWeightUnit();
  const lastWeighIn = useWeighIns().at(-1);
  const lastWeight = lastWeighIn && weightInUnit(lastWeighIn.kg, unit);

  const handleSubmit = () => {
    const parsed = parseLocaleFloat(bodyweight);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      inputRef.current?.flashError();
      return;
    }
    addWeighIns([{ at: Date.now(), kg: weightToKg(parsed, unit) }]);
    Toast.show({ text: `${parsed} ${unit}`, variant: "success" });
    setBodyweight("");
    setVisible(false);
  };

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={setVisible}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Title>Log bodyweight</Title>
        </View>
        <TextInput
          ref={inputRef}
          placeholder={
            lastWeight !== undefined
              ? `Bodyweight (${lastWeight} ${unit})`
              : `Bodyweight (${unit})`
          }
          keyboardType="numeric"
          submitBehavior={lastWeight !== undefined && !bodyweight ? "submit" : "blurAndSubmit"}
          returnKeyType={lastWeight !== undefined && !bodyweight ? "next" : "done"}
          value={bodyweight}
          onChangeText={setBodyweight}
          onSubmitEditing={() => {
            if (lastWeight !== undefined && !bodyweight) {
              setBodyweight(String(lastWeight));
            } else {
              handleSubmit();
            }
          }}
        />
        <Button style={styles.confirmButtonContainer} onPress={handleSubmit}>
          Log
        </Button>
      </View>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: space.lg,
  },
  header: {
    marginBottom: space.xl,
  },
  confirmButtonContainer: {
    marginTop: space.lg,
  },
});
