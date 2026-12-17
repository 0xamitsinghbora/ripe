import { getLocales } from "expo-localization";
import { useEffect, useState } from "react";
import { storage, subscribeToKey } from "@/lib/storage/mmkv";
import { resolvePricingMarket } from "@/shared/pricing/catalog";
import {
  PRICING_COUNTRY_OVERRIDE_KEY,
  readPricingCountryOverride,
  resolvePricingCountryCode,
  writePricingCountryOverride,
  type LocaleLike,
} from "./regionLogic";

export {
  PRICING_COUNTRY_OVERRIDE_KEY,
  readPricingCountryOverride,
  resolvePricingCountryCode,
  writePricingCountryOverride,
};

export function detectPricingCountryCode(profileCountry?: string | null): string {
  let locales: readonly LocaleLike[] = [];
  try {
    locales = getLocales();
  } catch {
    locales = [];
  }
  return resolvePricingCountryCode({
    overrideCode: readPricingCountryOverride(storage),
    locales,
    profileCountry,
  });
}

export function usePricingCountryCode(profileCountry?: string | null): {
  countryCode: string;
  market: ReturnType<typeof resolvePricingMarket>;
  hasOverride: boolean;
  setCountryOverride: (code: string | null) => void;
} {
  const [override, setOverride] = useState<string | null>(() =>
    readPricingCountryOverride(storage),
  );

  useEffect(() => {
    setOverride(readPricingCountryOverride(storage));
    return subscribeToKey(PRICING_COUNTRY_OVERRIDE_KEY, () => {
      setOverride(readPricingCountryOverride(storage));
    });
  }, []);

  const countryCode = detectPricingCountryCode(profileCountry);
  const market = resolvePricingMarket(countryCode);

  return {
    countryCode,
    market,
    hasOverride: override !== null,
    setCountryOverride: (code) => {
      writePricingCountryOverride(storage, code);
    },
  };
}
