import { type LucideProps } from "lucide-react-native";
import getColor from "../../../lib/ui/getColor";
// eslint-disable-next-line no-restricted-imports -- lucide has no avocado; the fat macro glyph is the one tabler icon kept.
import { IconAvocado } from "@tabler/icons-react-native";

export default function FatIcon(props: LucideProps) {
  return <IconAvocado color={getColor("fat")} {...props} />;
}
