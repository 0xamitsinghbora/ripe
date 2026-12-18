import { Link } from "expo-router";
import { ChefHatIcon } from "lucide-react-native";

import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { useAuthSession } from "@/lib/auth/authClient";
import { useFamily } from "@/lib/family/familySync";
import { myMember } from "@/lib/family/familyView";

/** On the Food tab, for whoever cooks for the family: opens the combined prep list. */
export default function FamilyCookCard() {
  const family = useFamily();
  const session = useAuthSession();
  const me = family ? myMember(family, session?.user.id) : undefined;
  if (!family || !me?.isCook) return null;

  const count = family.members.length;
  return (
    <ListSection>
      <Link href="/app/(mealPlan)/family-prep" asChild>
        <ListRow
          icon={ChefHatIcon}
          title="Cooking for the family"
          subtitle={`${count} ${count === 1 ? "person" : "people"} · one list for everyone`}
        />
      </Link>
    </ListSection>
  );
}
