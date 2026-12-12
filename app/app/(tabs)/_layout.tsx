import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Icon, Label, NativeTabs, VectorIcon } from "expo-router/unstable-native-tabs";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ActiveWorkoutMiniBar from "@/components/workout/session/ActiveWorkoutMiniBar";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export default function TabLayout() {
  const { t } = useTranslation();
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const miniBarBottom = insets.bottom + (process.env.EXPO_OS === "android" ? 84 : 56);

  return (
    <View style={styles.root}>
      <NativeTabs
        tintColor={color("text")}
        backgroundColor={color("bg")}
        indicatorColor={color("fill")}
        // Material shows only the selected tab's label with 4+ tabs; name every tab.
        labelVisibilityMode="labeled"
        iconColor={{
          default: color("textTertiary"),
          selected: color("text"),
        }}
        labelStyle={{
          default: { color: color("textTertiary") },
          selected: { color: color("text"), fontWeight: "600" },
        }}
        minimizeBehavior="onScrollDown"
      >
        <NativeTabs.Trigger name="index">
          <Label>{t("tabs.today")}</Label>
          <Icon
            sf={{ default: "house", selected: "house.fill" }}
            androidSrc={<VectorIcon family={MaterialIcons} name="home" />}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="diet">
          <Label>{t("tabs.diet")}</Label>
          <Icon
            sf={{ default: "fork.knife", selected: "fork.knife" }}
            androidSrc={<VectorIcon family={MaterialIcons} name="restaurant" />}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="add">
          <Label>{t("tabs.add")}</Label>
          <Icon
            sf={{ default: "plus.circle", selected: "plus.circle.fill" }}
            androidSrc={<VectorIcon family={MaterialIcons} name="add-circle" />}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="workout">
          <Label>{t("tabs.workout")}</Label>
          <Icon
            sf={{ default: "dumbbell", selected: "dumbbell.fill" }}
            androidSrc={<VectorIcon family={MaterialIcons} name="fitness-center" />}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile">
          <Label>{t("tabs.profile")}</Label>
          <Icon
            sf={{ default: "person.circle", selected: "person.circle.fill" }}
            androidSrc={<VectorIcon family={MaterialIcons} name="person" />}
          />
        </NativeTabs.Trigger>
      </NativeTabs>

      <View pointerEvents="box-none" style={[styles.miniBar, { bottom: miniBarBottom }]}>
        <ActiveWorkoutMiniBar />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  miniBar: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
  },
});
