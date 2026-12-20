/** The small part of Markdown the legal pages use, parsed once for the app and the website. */

export type Span = { text: string; bold?: boolean; href?: string };
export type Block =
  | { kind: "heading"; level: 1 | 2; text: string; id: string }
  | { kind: "paragraph"; spans: Span[] }
  | { kind: "list"; ordered: boolean; items: Span[][] }
  | { kind: "table"; head: Span[][]; rows: Span[][][] };

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;

/** Bold, links and email addresses. Bold text holds no links. */
export function parseSpans(text: string): Span[] {
  const spans: Span[] = [];
  let from = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > from) spans.push({ text: text.slice(from, match.index) });
    const [all, bold, label, href, email] = match;
    if (bold) spans.push({ text: bold, bold: true });
    else if (label) spans.push({ text: label, href });
    else spans.push({ text: email, href: `mailto:${email}` });
    from = match.index + all.length;
  }
  if (from < text.length) spans.push({ text: text.slice(from) });
  return spans;
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const cells = (line: string) =>
  line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => parseSpans(cell.trim()));

/** The words alone, for places that show no links or bold. */
export const plainText = (spans: readonly Span[]) => spans.map((span) => span.text).join("");

const ITEM = /^(?:-|(\d+)\.) (.+)$/;

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.split("\n").map((line) => line.trim());
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    /** Takes lines while they match, so one block is read at a time. */
    const take = (matches: (line: string) => boolean) => {
      const start = i;
      while (i < lines.length && matches(lines[i])) i += 1;
      return lines.slice(start, i);
    };
    const heading = /^(##?) (.+)$/.exec(line);
    if (line === "") {
      i += 1;
    } else if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length === 1 ? 1 : 2, text: heading[2], id: slug(heading[2]) });
      i += 1;
    } else if (line.startsWith("|")) {
      const [head, , ...rows] = take((l) => l.startsWith("|"));
      blocks.push({ kind: "table", head: cells(head), rows: rows.map(cells) });
    } else if (ITEM.test(line)) {
      const ordered = !line.startsWith("-");
      const items = take((l) => ITEM.test(l) && !l.startsWith("-") === ordered).map((l) => parseSpans(l.replace(ITEM, "$2")));
      blocks.push({ kind: "list", ordered, items });
    } else {
      // A bold question with its answer on the next line stays two paragraphs.
      blocks.push({ kind: "paragraph", spans: parseSpans(line) });
      i += 1;
    }
  }
  return blocks;
}
