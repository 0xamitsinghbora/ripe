import { BeanIcon, type LucideProps } from "lucide-react-native";
import getColor from "../../../lib/ui/getColor";

/**
 * Protein, drawn as a bean: dal and chana are where most Indian protein comes
 * from, and a drumstick read as "meat" to vegetarians, who are most users.
 */
export default function ProteinIcon(props: LucideProps) {
  return <BeanIcon color={getColor("protein")} {...props} />;
}
