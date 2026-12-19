import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { KEPT_FESTIVALS_KEY, setKeptFestivals } from "@/lib/db/repositories/festivalRepository";
import { useStoredJson } from "@/lib/storage/mmkv";
import { space } from "@/lib/ui/tokens";
import { FESTIVAL_NAMES, FESTIVALS, type Festival } from "@/shared/nutrition/festivals";

const ALL: Festival[] = [...FESTIVALS];

/** Which festivals the plan makes room for. All of them until some are turned off. */
export default function FestivalPicker() {
  const [kept] = useStoredJson<Festival[]>(KEPT_FESTIVALS_KEY, ALL);
  return (
    <Surface padding="lg" style={styles.card}>
      <View>
        <Text weight="600">Festivals you keep</Text>
        <Text variant="caption" tone="textSecondary">
          We offer to make room a few days before each
        </Text>
      </View>
      <View style={styles.chips}>
        {FESTIVALS.map((festival) => {
          const selected = kept.includes(festival);
          return (
            <Chip
              key={festival}
              compact
              label={FESTIVAL_NAMES[festival]}
              selected={selected}
              onPress={() => {
                setKeptFestivals(selected ? kept.filter((f) => f !== festival) : [...kept, festival]);
              }}
            />
          );
        })}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: space.sm, rowGap: space.md },
});
