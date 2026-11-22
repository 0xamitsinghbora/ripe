import type { LucideIcon } from "lucide-react-native";
import ListRow from "../ui/ListRow";

type Props = {
  text: string;
  Icon: LucideIcon;
  onPress?: () => void;
  /** Injected by SettingsGroup; separators are drawn by ListSection now. */
  isLast?: boolean;
  destructive?: boolean;
  rightText?: string;
};

/** A settings row — thin wrapper over `ListRow` (keeps `Link asChild` working). */
export default function SettingsItem({ text, Icon, onPress, destructive = false, rightText }: Props) {
  return <ListRow title={text} icon={Icon} value={rightText} destructive={destructive} onPress={onPress} />;
}
