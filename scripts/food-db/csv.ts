/**
 * Minimal CSV reader for the FDC download files.
 *
 * Works directly on a Buffer rather than decoding the file into one string.
 * `food_nutrient.csv` is tens of megabytes for SR Legacy and hundreds for FNDDS,
 * which pushes past what a single JS string handles comfortably, and there is no
 * reason to hold the whole thing twice.
 *
 * Handles the subset of CSV that FDC actually emits: comma separated, optional
 * double quoting, doubled quotes as an escape, CRLF or LF line endings. No
 * dependency, because pulling a CSV library in for four files is not worth the
 * supply-chain surface.
 */

const COMMA = 0x2c;
const QUOTE = 0x22;
const CR = 0x0d;
const LF = 0x0a;

/**
 * Calls `onRecord` for every record including the header.
 *
 * The array passed to `onRecord` is reused between records, so callers must copy
 * anything they intend to keep.
 */
export function forEachCsvRecord(
  buffer: Buffer,
  onRecord: (fields: string[], count: number) => void
): void {
  const length = buffer.length;
  let position = 0;
  const fields: string[] = [];

  while (position < length) {
    let count = 0;
    let endOfRecord = false;

    while (!endOfRecord) {
      let value: string;

      if (buffer[position] === QUOTE) {
        position += 1;
        let start = position;
        let pieces: string[] | null = null;

        for (;;) {
          if (position >= length) break;
          if (buffer[position] !== QUOTE) {
            position += 1;
            continue;
          }
          // A doubled quote is a literal quote; anything else closes the field.
          if (buffer[position + 1] === QUOTE) {
            pieces ??= [];
            pieces.push(buffer.toString("utf8", start, position + 1));
            position += 2;
            start = position;
            continue;
          }
          break;
        }

        const tail = buffer.toString("utf8", start, position);
        value = pieces ? pieces.join("") + tail : tail;
        if (position < length) position += 1; // closing quote
      } else {
        const start = position;
        while (
          position < length &&
          buffer[position] !== COMMA &&
          buffer[position] !== CR &&
          buffer[position] !== LF
        ) {
          position += 1;
        }
        value = buffer.toString("utf8", start, position);
      }

      fields[count] = value;
      count += 1;

      if (position >= length) {
        endOfRecord = true;
      } else if (buffer[position] === COMMA) {
        position += 1;
      } else {
        // CR, LF or CRLF.
        if (buffer[position] === CR) position += 1;
        if (position < length && buffer[position] === LF) position += 1;
        endOfRecord = true;
      }
    }

    // Skip the blank record a trailing newline produces.
    if (count === 1 && fields[0] === "") continue;

    onRecord(fields, count);
  }
}

/**
 * Resolves column positions from a header record.
 *
 * @throws Error naming the missing column, since a silently absent column would
 *   produce a database full of zeros.
 */
export function columnIndexes<K extends string>(
  header: readonly string[],
  columns: readonly K[],
  fileName: string
): Record<K, number> {
  const normalized = header.map((name) =>
    name.trim().toLowerCase().replace(/^\ufeff/, "")
  );

  const result = {} as Record<K, number>;
  for (const column of columns) {
    const index = normalized.indexOf(column);
    if (index === -1) {
      throw new Error(
        `${fileName} has no "${column}" column (found: ${normalized.join(", ")})`
      );
    }
    result[column] = index;
  }
  return result;
}
