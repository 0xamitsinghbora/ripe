/**
 * The link in what someone pasted: a bare address, or the text an app's share
 * button gives ("Look at this https://…"). Null when there is none.
 */
export function recipeLink(text: string): string | null {
  const full = webLink(text);
  if (full) return full;
  const bare = text.trim();
  return /^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(bare) ? `https://${bare}` : null;
}

/** The first address written out with http(s) in some text. Stricter than `recipeLink`: "well.done" isn't one. */
export function webLink(text: string): string | null {
  const found = /https?:\/\/[^\s<>"']+/i.exec(text)?.[0];
  return found ? found.replace(/[.,)!]+$/, "") : null;
}
