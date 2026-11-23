import TextInput from "@/components/workout/ui/TextInput";
import { SearchIcon, XIcon } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

type Props = {
  search: string;
  setSearch: (value: string) => void;
}

export default function ExercisesSearchBar({ search, setSearch }: Props) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  return (
    <View style={styles.textInputContainer}>
      <TextInput
        placeholder={t("common.search")}
        style={styles.textInput}
        value={search}
        onChangeText={setSearch}
      />
      <View style={styles.searchIconContainer}>
        <SearchIcon color={getColor("mutedForeground")} size={18} />
      </View>
      {search && (
        <Pressable accessibilityRole="button" accessibilityLabel={t("common.clearSearch")}
          style={styles.clearIconContainer}
          onPress={() => { setSearch(""); }}
        >
          <XIcon color={getColor("mutedForeground")} size={18} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  textInputContainer: {
    position: "relative",
    marginHorizontal: 16,
  },
  textInput: {
    paddingHorizontal: 40,
  },
  searchIconContainer: {
    position: "absolute",
    height: "100%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  clearIconContainer: {
    position: "absolute",
    height: "100%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    right: 0,
  },
});
