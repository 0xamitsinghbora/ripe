import type { StorageLike } from "@/lib/storage/migrations";

export const PRICING_COUNTRY_OVERRIDE_KEY = "pricing.country_override";

export type LocaleLike = {
  regionCode?: string | null;
};

/**
 * Pure country code resolver for regional pricing and tier rules.
 * Priority: explicit override -> device locale region -> profile country -> "US".
 */
export function resolvePricingCountryCode(params: {
  overrideCode?: string | null;
  locales?: readonly LocaleLike[];
  profileCountry?: string | null;
}): string {
  const override = params.overrideCode?.trim().toUpperCase();
  if (override && /^[A-Z]{2}$/.test(override)) {
    return override;
  }

  for (const locale of params.locales ?? []) {
    const region = locale.regionCode?.trim().toUpperCase();
    if (region && /^[A-Z]{2}$/.test(region)) {
      return region;
    }
  }

  const profileRegion = params.profileCountry?.trim().toUpperCase();
  if (profileRegion && /^[A-Z]{2}$/.test(profileRegion)) {
    return profileRegion;
  }

  return "US";
}

export function readPricingCountryOverride(store: StorageLike): string | null {
  const raw = store.getString(PRICING_COUNTRY_OVERRIDE_KEY)?.trim().toUpperCase();
  return raw && /^[A-Z]{2}$/.test(raw) ? raw : null;
}

export function writePricingCountryOverride(
  store: StorageLike,
  countryCode: string | null,
): void {
  const normalized = countryCode?.trim().toUpperCase();
  if (!normalized || !/^[A-Z]{2}$/.test(normalized)) {
    store.delete(PRICING_COUNTRY_OVERRIDE_KEY);
    return;
  }
  store.set(PRICING_COUNTRY_OVERRIDE_KEY, normalized);
}
