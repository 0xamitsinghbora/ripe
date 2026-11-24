import LookGrid from "@/components/body/LookGrid";
import { ScreenHeader, ScreenHeaderBackButton } from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { updateFromLook } from "@/lib/body/replan";
import { useProfile } from "@/lib/db/hooks";
import { applyPlanUpdate } from "@/lib/db/repositories/profileRepository";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { useTranslation } from "@/lib/i18n";
import { useRouter } from "expo-router";

/** Asked when a step of the plan ends: one tap checks the goal weight. */
export default function LookScreen() {
  const { scrollY, onScroll } = useScrollY();
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile();
  const { data } = profile;

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
      </ScreenHeader>
      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle title={t("look.again")} description={t("look.description")} />
        {data && (
          <LookGrid
            data={data}
            onSelect={(key) => {
              const answered = { ...data, look: { key, weight: data.weight } };
              applyPlanUpdate(updateFromLook(profile, answered, Date.now()));
              router.back();
            }}
          />
        )}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}
