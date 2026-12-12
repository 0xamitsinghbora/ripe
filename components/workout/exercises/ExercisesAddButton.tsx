import { PlusIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet } from "react-native";
import Button from "../ui/Button";
import AddExerciseModal from "./AddExerciseModal";
import FullScreenModal from "../ui/FullScreenModal";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { radius } from "@/lib/ui/tokens";

export default function ExercisesAddButton() {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const [logScreenVisible, setLogScreenVisible] = useState(false);

  return (
    <>
      <Button accessibilityLabel={t("exerciseList.new")}
        variant="ghost"
        containerStyle={styles.buttonContainer}
        pressableStyle={styles.buttonPressable}
        onPress={() => { setLogScreenVisible(true); }}
      >
        <PlusIcon color={getColor("text")} />
      </Button>

      <FullScreenModal
        modalVisible={logScreenVisible}
        setModalVisible={setLogScreenVisible}
      >
        <AddExerciseModal onClose={() => { setLogScreenVisible(false); }} />
      </FullScreenModal>
    </>
  );
}

const styles = StyleSheet.create({
  buttonContainer: {
    position: "absolute",
    top: 0,
    right: 16,
    borderRadius: radius.full,
    zIndex: 10,
  },
  buttonPressable: {
    borderRadius: radius.full,
    padding: 10,
    height: 42,
    width: 42,
  },
});
