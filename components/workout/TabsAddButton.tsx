import getColor from "@/lib/workout/getColor";
import FlowLogo from "@/assets/svg/flow-logo.svg";
import { useState } from "react";
import { StyleSheet } from "react-native";
import LogScreen from "./log/LogScreen";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Button from "@/components/workout/ui/Button";
import FullScreenModal from "./ui/FullScreenModal";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

export default function TabsAddButton() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const [modalVisible, setModalVisible] = useState(false);

  const { bottom: bottomInset } = useSafeAreaInsets();
  const tabsHeight = 49 + bottomInset;
  const size = 59 + Math.max(0, bottomInset / 2 - 10);

  return (
    <>
      <Button
        variant="primary"
        containerStyle={[
          styles.floatingButtonContainer,
          { bottom: tabsHeight - size + 10, height: size, width: size },
        ]}
        pressableStyle={[
          styles.floatingButtonPressable,
          { height: size, width: size },
        ]}
        android_ripple={{
          color: getColor("background", 0.25),
          radius: 30,
        }}
        onPress={() => {
          setModalVisible(true);
        }}
      >
        <FlowLogo
          width={30}
          height={30}
          color={getColor("primaryForeground")}
        />
      </Button>

      <FullScreenModal
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
        safeArea={false}
      >
        <LogScreen
          onClose={() => {
            setModalVisible(false);
          }}
        />
      </FullScreenModal>
    </>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  floatingButtonContainer: {
    position: "absolute",
    left: "50%",
    borderRadius: 9999,
    backgroundColor: getColor("background"),
    transform: [{ translateX: "-50%" }],
    zIndex: 10,
  },
  floatingButtonPressable: {
    borderRadius: 9999,
    elevation: 5,
    shadowColor: getColor("black"),
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
  },
});
