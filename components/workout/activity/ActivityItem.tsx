import getColor from "@/lib/workout/getColor";
import { ActivityEntry } from "@/lib/workout/hooks/useActivity";
import { formatLocalDate } from "@/lib/units/temporal";
import { Dimensions, FlatList, StyleSheet, View } from "react-native";
import Description from "../ui/Description";
import Text from "../ui/Text";
import ActivityLogItem from "./ActivityLogItem";
import useThemedStyles from "@/lib/ui/useThemedStyles";

type Props = {
  item: ActivityEntry;
};

export default function ActivityItem({ item }: Props) {
  const styles = useThemedStyles(makeStyles);
  const { logs, date } = item;

  return (
    <View style={styles.container}>
      <Description style={styles.description}>
        {formatLocalDate(date, {
          month: "long",
          day: "2-digit",
          year: "numeric",
        })}
      </Description>

      {logs.length === 0 && (
        <View style={styles.noActivityView}>
          <Text style={styles.noActivityText}>No activity</Text>
        </View>
      )}

      {logs.length > 0 && (
        <FlatList
          data={logs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 16 }}
          renderItem={({ item }) => <ActivityLogItem log={item} />}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          overScrollMode="never"
        />
      )}
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    width: Dimensions.get("window").width,
  },
  description: {
    marginTop: 4,
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  noActivityView: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  noActivityText: {
    fontSize: 14,
    color: getColor("mutedForeground"),
    marginTop: -50,
  },
});
