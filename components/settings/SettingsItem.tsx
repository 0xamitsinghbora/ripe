import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import ListRow from "../ui/ListRow";

type Props = {
  text: string;
  Icon: LucideIcon;
  onPress?: () => void;
  /** Injected by SettingsGroup; separators are drawn by ListSection now. */
  isLast?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  rightText?: string;
  trailing?: ReactNode;
};

/** A settings row — thin wrapper over `ListRow` (keeps `Link asChild` working). */
export default function SettingsItem({
  text,
  Icon,
  onPress,
  destructive = false,
  disabled = false,
  rightText,
  trailing,
}: Props) {
  return (
    <ListRow
      title={text}
      icon={Icon}
      value={rightText}
      trailing={trailing}
      destructive={destructive}
      disabled={disabled}
      onPress={onPress}
    />
  );
}
