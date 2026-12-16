/**
 * The testID e2e flows use to know which screen is showing:
 * `screen-<scope>-<route>`, with expo-router group parentheses dropped.
 * Examples: ("", "(home)/calories") -> "screen-home-calories",
 * ("mealPlan", "shopping") -> "screen-mealPlan-shopping".
 * A bare group such as "(tabs)" is a nested navigator, not a screen: undefined.
 */
export function screenTestId(scope: string, routeName: string): string | undefined {
  if (/^\([^/]*\)$/.test(routeName)) return undefined;
  const parts = [scope, ...routeName.split("/")]
    .map((part) => part.replace(/^\((.*)\)$/, "$1").trim())
    .filter(Boolean);
  if (parts.length === 0) return undefined;
  return `screen-${parts.join("-")}`;
}
