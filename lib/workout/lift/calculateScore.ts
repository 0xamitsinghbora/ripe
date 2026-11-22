import calculateOneRepMax from "./calculateOneRepMax";

type Params = {
  weight: number;
  reps: number;
  bodyweight: number | null;
}

const defaultBodyweight = 70;

export default function calculateScore({
  weight,
  reps,
  bodyweight,
}: Params): number {
  return (
    (calculateOneRepMax({ weight, reps }) * 100) /
    // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- 0 must fall back too
    (bodyweight || defaultBodyweight)
  );
}
