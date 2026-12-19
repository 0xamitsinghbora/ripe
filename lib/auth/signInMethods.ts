const NAMES: Record<string, string> = { apple: "Apple", google: "Google", email: "email", "email-otp": "email" };

/** "Signed in with Google and email"; just "Signed in" while the methods aren't known. */
export function signedInWith(providers: readonly string[] | undefined): string {
  const names = [...new Set((providers ?? []).map((id) => NAMES[id] ?? id))];
  const last = names.pop();
  if (last === undefined) return "Signed in";
  return `Signed in with ${names.length > 0 ? `${names.join(", ")} and ` : ""}${last}`;
}
