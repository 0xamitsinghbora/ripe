/**
 * The link in what someone pasted: a bare address, or the text an app's share
 * button gives ("Look at this https://…"). Null when there is none.
 */
export function recipeLink(text: string): string | null {
  const full = /https?:\/\/[^\s<>"']+/i.exec(text)?.[0];
  if (full) return full.replace(/[.,)!]+$/, "");
  const bare = text.trim();
  return /^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(bare) ? `https://${bare}` : null;
}
