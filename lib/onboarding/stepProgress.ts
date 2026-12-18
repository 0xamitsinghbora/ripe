/**
 * Where the user is in onboarding, counting only the steps they will see:
 * the intro (index 0) has no progress header, and skipped steps never show,
 * so neither counts toward "3/14".
 */
export function stepProgress(
  skipped: readonly boolean[],
  current: number,
): { position: number; total: number } {
  let total = 0;
  let position = 0;
  skipped.forEach((skip, index) => {
    if (index === 0 || skip) return;
    if (index < current) position++;
    total++;
  });
  return { position, total };
}
