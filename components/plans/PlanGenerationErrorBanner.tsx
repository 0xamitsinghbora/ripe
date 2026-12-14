import ErrorBanner from "@/components/ui/ErrorBanner";
import { cancelPlanGeneration, usePlanGeneration, type PlanKind } from "@/lib/plans/planGeneration";

/** Inline retry/dismiss banner when background meal or workout plan generation fails. */
export default function PlanGenerationErrorBanner({ kind }: { kind: PlanKind }) {
  const generation = usePlanGeneration(kind);
  if (generation.status !== "failed") return null;

  return (
    <ErrorBanner
      message={generation.errorMessage}
      actionLabel="Try again"
      onAction={generation.retry}
      onDismiss={() => {
        cancelPlanGeneration(kind);
      }}
    />
  );
}
