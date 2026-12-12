import useMacroBuckets from "./useMacroBuckets";

/** Calories eaten per day, bucketed for charts. See `useMacroBuckets`. */
export default function useCalorieBuckets() {
  return useMacroBuckets("calories");
}
