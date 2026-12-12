import { formatLocalDate } from "@/lib/units/temporal";
import { PlusIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet } from "react-native";
import LogScreen from "../log/LogScreen";
import Button from "../ui/Button";
import FullScreenModal from "../ui/FullScreenModal";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { radius } from "@/lib/ui/tokens";

type Props = {
  date: Date;
}

export default function ActivityAdd({ date }: Props) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const [modalVisible, setModalVisible] = useState(false);
  const formattedDate = formatLocalDate(date, { month: "long", day: "2-digit", year: "numeric" });

  return (
    <>
      <Button accessibilityLabel={t("activity.log")}
        variant="ghost"
        containerStyle={styles.buttonContainer}
        pressableStyle={styles.buttonPressable}
        onPress={() => { setModalVisible(true); }}
      >
        <PlusIcon color={getColor("text")} />
      </Button>

      <FullScreenModal
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
        safeArea={false}
      >
        <LogScreen
          onClose={() => { setModalVisible(false); }}
          logDate={date}
          logLiftTitle={t("activity.addLift")}
          logLiftDescription={formattedDate}
          logBodyweightTitle={t("activity.addBodyweight")}
          logBodyweightDescription={formattedDate}
        />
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
