import getColor from "@/lib/ui/getColor";
import searchItems from "@/lib/workout/utils/searchItems";
import { StarIcon, XIcon } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInputProps,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import TextInput, { TextInputHandle } from "./TextInput";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { minTouch, radius } from "@/lib/ui/tokens";

type ComboBoxProps = {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  editable?: boolean;
  onInputFocus?: () => void;
  onInputBlur?: () => void;
  inputProps?: TextInputProps;
  inputRef?: React.Ref<TextInputHandle>;
  favorites?: string[];
  clearable?: boolean;
}

export default function ComboBox({
  options,
  value,
  onChange,
  placeholder = "",
  editable = true,
  onInputFocus,
  onInputBlur,
  inputProps,
  inputRef,
  favorites = [],
  clearable = false,
}: ComboBoxProps) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const [searchText, setSearchText] = useState(value);
  const [filteredOptions, setFilteredOptions] = useState<string[]>(options);
  const [showDropdown, setShowDropdown] = useState(false);
  const [visible, setVisible] = useState(showDropdown);

  useEffect(() => {
    setSearchText(value);
  }, [value]);

  const favoritesSet = new Set(favorites);
  const sortedOptions = favorites.length
    ? [...filteredOptions].sort(
        (a, b) => (favoritesSet.has(b) ? 1 : 0) - (favoritesSet.has(a) ? 1 : 0)
      )
    : filteredOptions;

  const handleChangeText = (text: string) => {
    setSearchText(text);
    onChange(text);

    setFilteredOptions(
      searchItems({
        items: options,
        query: text,
        getText: (item) => item,
      })
    );
    setShowDropdown(true);
  };

  const handleClear = () => {
    setSearchText("");
    onChange("");
    handleChangeText("");
    if (inputRef && "current" in inputRef) {
      inputRef.current?.focus();
    }
  };

  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.9);
  const dropdownHeight = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { scale: scale.value },
      { translateY: (-dropdownHeight.value * (1 - scale.value)) / 2 },
    ],
  }));

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    if (showDropdown) {
      setVisible(true);
      opacity.value = withTiming(1, {
        duration: 200,
        easing: Easing.out(Easing.ease),
      });
      scale.value = withTiming(1, {
        duration: 200,
        easing: Easing.out(Easing.ease),
      });
    } else {
      opacity.value = withTiming(0, {
        duration: 200,
        easing: Easing.out(Easing.ease),
      });
      scale.value = withTiming(0.9, {
        duration: 200,
        easing: Easing.out(Easing.ease),
      });
      timeout = setTimeout(() => { setVisible(false); }, 200);
    }
    return () => { clearTimeout(timeout); };
  }, [showDropdown, opacity, scale]);

  return (
    <View style={styles.container}>
      <TextInput
        {...inputProps}
        style={[inputProps?.style, styles.textInput]}
        placeholder={placeholder}
        value={searchText}
        onChangeText={handleChangeText}
        editable={editable}
        ref={inputRef}
        onFocus={() => {
          onInputFocus?.();
          setShowDropdown(true);
        }}
        onBlur={() => {
          onInputBlur?.();
          setTimeout(() => { setShowDropdown(false); }, 100);
        }}
        onSubmitEditing={(e) => {
          const first = sortedOptions[0];
          setSearchText(first);
          onChange(first);
          setShowDropdown(false);

          inputProps?.onSubmitEditing?.(e);
        }}
        submitBehavior={inputProps?.submitBehavior ?? "submit"}
      />
      {clearable && searchText ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t("common.clear")} style={styles.clearIconContainer} onPress={handleClear}>
          <XIcon color={getColor("textSecondary")} size={18} />
        </Pressable>
      ) : null}
      {visible && sortedOptions.length > 0 && (
        <Animated.View
          style={[styles.dropdown, animatedStyle]}
          onLayout={(e) => {
            dropdownHeight.value = e.nativeEvent.layout.height;
          }}
        >
          <FlatList
            keyboardShouldPersistTaps="handled"
            data={sortedOptions}
            keyExtractor={(item, index) => `${item}-${index}`}
            showsVerticalScrollIndicator={false}
            overScrollMode="never"
            bounces={false}
            alwaysBounceVertical={false}
            renderItem={({ item }) => (
              <Pressable
                style={styles.dropdownItem}
                android_ripple={{ color: getColor("fill") }}
                onPress={() => {
                  setSearchText(item);
                  onChange(item);
                  setShowDropdown(false);
                }}
              >
                <Text style={styles.dropdownItemText}>{item}</Text>
                {favoritesSet.has(item) && (
                  <View style={styles.starIconContainer}>
                    <StarIcon
                      size={18}
                      color={getColor("accent")}
                      fill={getColor("accent")}
                      strokeWidth={1.75}
                    />
                  </View>
                )}
              </Pressable>
            )}
          />
        </Animated.View>
      )}
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    position: "relative",
  },
  textInput: {
    paddingRight: 40,
  },
  dropdown: {
    position: "absolute",
    top: 45,
    left: 0,
    right: 0,
    maxHeight: 221,
    backgroundColor: getColor("bg"),
    borderColor: getColor("border"),
    borderWidth: 1,
    borderRadius: radius.sm,
    elevation: 1,
    zIndex: 1000,
    overflow: "hidden",
  },
  dropdownItemText: {
    color: getColor("text"),
    flexShrink: 1,
  },
  dropdownItem: {
    minHeight: minTouch,
    padding: 12,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomColor: getColor("border"),
  },
  starIconContainer: {
    justifyContent: "center",
    alignItems: "center",
  },
  clearIconContainer: {
    position: "absolute",
    minWidth: minTouch,
    height: "100%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    right: 0,
  },
});
