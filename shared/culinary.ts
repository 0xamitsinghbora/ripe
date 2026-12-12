/**
 * Automatically determine the default culinary style based on country code.
 */
export function getDefaultCulinaryPreference(
  countryCode?: string
): "east_asian" | "mediterranean" | "latin_american" | "middle_eastern" | "indian" | "global" {
  if (!countryCode) return "global";
  const code = countryCode.toUpperCase();

  // South Asia / Indian
  if (["IN", "PK", "BD", "LK", "NP", "BT"].includes(code)) {
    return "indian";
  }

  // East & Southeast Asia
  if (
    ["JP", "KR", "CN", "TW", "HK", "VN", "TH", "SG", "MY", "PH", "ID"].includes(
      code
    )
  ) {
    return "east_asian";
  }

  // Mediterranean
  if (["GR", "IT", "ES", "PT", "CY", "HR", "MT"].includes(code)) {
    return "mediterranean";
  }

  // Latin America
  if (
    [
      "MX",
      "BR",
      "AR",
      "CO",
      "CL",
      "PE",
      "VE",
      "EC",
      "GT",
      "CU",
      "DO",
      "CR",
      "PA",
      "UY",
      "BO",
      "PY",
    ].includes(code)
  ) {
    return "latin_american";
  }

  // Middle East & North Africa
  if (
    [
      "AE",
      "SA",
      "QA",
      "KW",
      "OM",
      "BH",
      "EG",
      "TR",
      "LB",
      "JO",
      "IL",
      "IQ",
      "MA",
      "DZ",
      "TN",
      "YE",
    ].includes(code)
  ) {
    return "middle_eastern";
  }

  // Global / Western default (US, CA, GB, AU, NZ, DE, FR, etc.)
  return "global";
}
