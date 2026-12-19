import { useRouter } from "expo-router";
import { StarIcon } from "lucide-react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import TileRow from "@/components/ui/TileRow";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import { formatLocalDate } from "@/lib/units/temporal";

/** Ripe Pro, and the rarely used things one level down. */
export default function ProfileAccountRows() {
  const router = useRouter();
  const { isPaid, expiresAt } = useEntitlementState();
  const until = expiresAt
    ? `Active until ${formatLocalDate(new Date(expiresAt), { day: "numeric", month: "short", year: "numeric" })}`
    : "Active";
  return (
    <ListSection>
      <TileRow
        family="carbs"
        icon={StarIcon}
        title="Ripe Pro"
        subtitle={isPaid ? until : "Batch prep, more photo logs"}
        onPress={() => {
          router.push("/app/(settings)/pro");
        }}
      />
      <ListRow
        title="Account, data and help"
        onPress={() => {
          router.push("/app/(settings)/account");
        }}
      />
    </ListSection>
  );
}
