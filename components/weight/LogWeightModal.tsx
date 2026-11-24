import { Toast } from "@/components/ui/Toast";
import LogBodyweight from "@/components/workout/log/LogBodyweight";
import FullScreenModal from "@/components/workout/ui/FullScreenModal";
import { useWorkoutContext } from "@/context/WorkoutContext";
import { space } from "@/lib/ui/tokens";
import useWeightUnit from "@/lib/units/useWeightUnit";
import uuidv4 from "@/lib/utils/uuidv4";
import { StyleSheet, View } from "react-native";

type Props = {
  visible: boolean;
  setVisible: (visible: boolean) => void;
};

/** Logs today's weight into the same log the workout screens use. */
export default function LogWeightModal({ visible, setVisible }: Props) {
  const { setWorkoutData } = useWorkoutContext();
  const unit = useWeightUnit();

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={setVisible}>
      <View style={styles.container}>
        <LogBodyweight
          handleLog={({ bodyweight }) => {
            setWorkoutData((prev) => ({
              ...prev,
              bodyweightLogs: [
                ...prev.bodyweightLogs,
                { id: uuidv4(), date: new Date(), bodyweight, unit },
              ],
            }));
            Toast.show({ text: `${bodyweight} ${unit}`, variant: "success" });
          }}
          onClose={() => {
            setVisible(false);
          }}
        />
      </View>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: space.lg,
  },
});
