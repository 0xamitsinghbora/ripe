import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import TravelSheet from "@/components/travel/TravelSheet";
import { useFamily } from "@/lib/family/familySync";
import { useProgressPhotos } from "@/lib/db/repositories/progressPhotoRepository";
import { formatHeight } from "@/lib/units/localization";
import type { Profile } from "@/shared/domain";
import { Link } from "expo-router";
import { useState } from "react";

type Props = {
  profile: Profile;
  cycleEnabled: boolean;
};

/**
 * Everything that shapes the plan: the goal, the answers behind it (one row
 * that opens them), and the plan's setup. Rows carry their state as a value
 * instead of an icon.
 */
export default function ProfilePlanSection({
  profile,
  cycleEnabled,
}: Props) {
  const data = profile.data;
  const [travelOpen, setTravelOpen] = useState(false);
  const family = useFamily();
  const photoCount = useProgressPhotos().length;

  const aboutSummary = data
    ? formatHeight(data.height, data.measurementSystem)
    : undefined;

  return (
    <>
      <ListSection title="Your plan">
        <Link href="/app/(settings)/generateMacroTargets" asChild>
          <ListRow title="Change my goal" />
        </Link>
        {data ? (
          <Link href={"/app/(settings)/about"} asChild>
            <ListRow title="About you" value={aboutSummary} />
          </Link>
        ) : null}
        <Link href={"/app/(settings)/tape"} asChild>
          <ListRow title="Make my plan more accurate" />
        </Link>
        <Link href={"/app/(home)/photos"} asChild>
          <ListRow
            title="Progress photos"
            value={photoCount > 0 ? `${photoCount} ${photoCount === 1 ? "photo" : "photos"}` : undefined}
          />
        </Link>
        {/* Opt-in and on this phone only: reads a weight jump around a period as water. */}
        {data?.sex === "female" ? (
          <Link href={"/app/(settings)/cycle"} asChild>
            <ListRow
              title="Period & menopause"
              value={
                data.menopauseStage === "perimenopause"
                  ? "Perimenopause"
                  : data.menopauseStage === "menopause"
                    ? "Menopause"
                    : cycleEnabled
                      ? "On"
                      : undefined
              }
            />
          </Link>
        ) : null}
        {/* How the meal plan is cooked and where: set up once, changed rarely. */}
        <Link href={"/app/(settings)/family"} asChild>
          <ListRow
            title="Family"
            value={family ? `${family.members.length} ${family.members.length === 1 ? "person" : "people"}` : undefined}
          />
        </Link>
        <Link href={"/app/(settings)/household"} asChild>
          <ListRow
            title="Household kitchen"
            value={data?.household?.enabled ? "On" : undefined}
          />
        </Link>
        <ListRow
          title="Travel mode"
          value={data?.travel?.active ? "On" : undefined}
          onPress={() => {
            setTravelOpen(true);
          }}
        />
      </ListSection>
      {/* Outside the group: a child there would get a row separator. */}
      <TravelSheet
        visible={travelOpen}
        onClose={() => {
          setTravelOpen(false);
        }}
      />
    </>
  );
}
