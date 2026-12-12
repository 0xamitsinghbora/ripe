import { memo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Trash2Icon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { addContainer, deleteContainer, MAX_CONTAINERS, useContainers } from "@/lib/food/personal";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { CONTAINER_KINDS, type ContainerKind } from "@/shared/api";

/** A starting size per kind, so most users only confirm it. */
const DEFAULT_ML: Record<ContainerKind, number> = { katori: 150, bowl: 250, glass: 250, mug: 250 };

/**
 * The user's own katoris, bowls, glasses and mugs (ISS-041). "1 katori dal"
 * and meal photos use their real size instead of a standard one.
 */
const AddContainerForm = memo(function AddContainerForm() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ContainerKind>("katori");
  const [nameResetKey, setNameResetKey] = useState(0);
  const nameRef = useRef("");
  const [ml, setMl] = useState(String(DEFAULT_ML.katori));

  const kindLabel = (k: ContainerKind) => t(`containers.kind.${k}`);

  const handleSave = () => {
    const size = Number(ml);
    if (!Number.isFinite(size) || size < 10 || size > 2000) {
      Toast.show({ text: t("containers.invalidSize"), variant: "error" });
      return;
    }
    addContainer({ name: nameRef.current.trim() || kindLabel(kind), kind, ml: size });
    haptic.success();
    nameRef.current = "";
    setNameResetKey((k) => k + 1);
  };

  return (
    <View style={styles.form}>
      <Text variant="title2">{t("containers.add")}</Text>
      <SegmentedControl
        options={CONTAINER_KINDS.map(kindLabel)}
        selectedOption={kindLabel(kind)}
        onChange={(option) => {
          const next = CONTAINER_KINDS.find((k) => kindLabel(k) === option) ?? "katori";
          setKind(next);
          setMl(String(DEFAULT_ML[next]));
        }}
      />
      <TextInput
        key={`container-name-${nameResetKey}`}
        label={t("containers.name")}
        placeholder={t("containers.namePlaceholder")}
        defaultValue=""
        onChangeText={(txt) => {
          nameRef.current = txt;
        }}
        maxLength={40}
      />
      <TextInput
        label={t("containers.size")}
        suffix="ml"
        keyboardType="number-pad"
        value={ml}
        onChangeText={(text) => {
          setMl(text.replace(/[^0-9]/g, ""));
        }}
        maxLength={4}
      />
      <Button onPress={handleSave}>{t("containers.save")}</Button>
    </View>
  );
});

export default function ContainersScreen() {
  const { t } = useTranslation();
  const { color } = useColors();
  const containers = useContainers();

  const kindLabel = (k: ContainerKind) => t(`containers.kind.${k}`);

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        scrollViewProps={{ keyboardShouldPersistTaps: "handled" }}
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle description={t("containers.description")} />

        {containers.length > 0 ? (
          <ListSection>
            {containers.map((container) => (
              <ListRow
                key={container.id}
                title={container.name}
                subtitle={`${kindLabel(container.kind)} · ${String(container.ml)} ml`}
                chevron={false}
                trailing={
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={t("containers.delete", { name: container.name })}
                    hitSlop={12}
                    onPress={() => {
                      haptic.warning();
                      deleteContainer(container.id);
                    }}
                  >
                    <Trash2Icon size={18} color={color("danger")} />
                  </PressableScale>
                }
              />
            ))}
          </ListSection>
        ) : (
          <Text variant="subhead" tone="textSecondary" style={styles.empty}>
            {t("containers.empty")}
          </Text>
        )}

        {containers.length < MAX_CONTAINERS ? <AddContainerForm /> : null}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  empty: {
    paddingVertical: space.md,
  },
  form: {
    gap: space.md,
    paddingTop: space.xl,
    paddingBottom: space["2xl"],
  },
});
