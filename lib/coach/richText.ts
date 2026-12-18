/** A run of coach text, bold or plain. */
export type TextRun = { text: string; bold: boolean };

/**
 * Splits a coach answer on `**bold**` markers for display. An unclosed `**`
 * is shown as plain text rather than bolding the rest of the answer.
 */
export function parseBold(text: string): TextRun[] {
  const runs: TextRun[] = [];
  const push = (part: string, bold: boolean) => {
    if (!part) return;
    const last = runs.at(-1);
    if (last?.bold === bold) last.text += part;
    else runs.push({ text: part, bold });
  };
  let rest = text;
  for (;;) {
    const open = rest.indexOf("**");
    const close = open === -1 ? -1 : rest.indexOf("**", open + 2);
    if (open === -1 || close === -1) {
      push(rest, false);
      break;
    }
    push(rest.slice(0, open), false);
    const inner = rest.slice(open + 2, close);
    if (inner.trim()) push(inner, true);
    else push(rest.slice(open, close + 2), false);
    rest = rest.slice(close + 2);
  }
  return runs;
}
