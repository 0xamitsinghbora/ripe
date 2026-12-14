/**
 * Parses JSON out of a model reply, tolerating the usual small-model habits:
 * markdown fences, chatter around the object, trailing commas, unquoted keys.
 */
export default function parseModelJson(text: string): unknown {
  let body = text.trim();

  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(body);
  if (fenced?.[1]) body = fenced[1].trim();

  const firstBrace = body.indexOf("{");
  const firstBracket = body.indexOf("[");
  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    const last = body.lastIndexOf("}");
    if (last !== -1) body = body.slice(firstBrace, last + 1);
  } else if (firstBracket !== -1) {
    const last = body.lastIndexOf("]");
    if (last !== -1) body = body.slice(firstBracket, last + 1);
  }

  const withoutTrailingCommas = (s: string) => s.replace(/,\s*([\]}])/g, "$1");
  const attempts = [
    body,
    withoutTrailingCommas(body),
    withoutTrailingCommas(body.replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')),
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      return JSON.parse(attempt);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
