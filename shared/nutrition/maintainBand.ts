/** How far either side of the goal weight still counts as keeping it, in kg. */
export const MAINTAIN_BAND_KG = 1;

export type BandStatus = "within" | "above" | "below";

/** Where the trend weight sits against the maintenance band, and the band as text: "67.0 to 69.0 kg". */
export function maintainBand(aroundKg: number, trendKg: number): { status: BandStatus; low: number; high: number; label: string } {
  const low = Math.round((aroundKg - MAINTAIN_BAND_KG) * 10) / 10;
  const high = Math.round((aroundKg + MAINTAIN_BAND_KG) * 10) / 10;
  const status: BandStatus = trendKg > high ? "above" : trendKg < low ? "below" : "within";
  return { status, low, high, label: `${low.toFixed(1)} to ${high.toFixed(1)} kg` };
}
