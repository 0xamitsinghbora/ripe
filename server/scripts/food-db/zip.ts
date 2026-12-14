/**
 * Minimal ZIP reader for the FDC download archives.
 *
 * Node ships `zlib` but no archive reader, and the alternatives are a dependency
 * or shelling out to `tar`/`Expand-Archive` — the former for ~120 lines of
 * well-specified format, the latter differing per platform (GNU tar cannot read
 * zip at all). Reading the central directory ourselves keeps the build script
 * dependency-free and identical on Windows, macOS and Linux.
 *
 * Only what these archives use is supported: stored and deflated entries, no
 * encryption, no ZIP64. Anything else fails loudly.
 */

import { inflateRawSync } from "node:zlib";

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const ZIP64_EOCD_LOCATOR_SIGNATURE = 0x07064b50;

const METHOD_STORED = 0;
const METHOD_DEFLATED = 8;

export type ZipEntry = {
  /** Path inside the archive, forward slashes. */
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
};

/** Locates the end-of-central-directory record by scanning backwards. */
function findEndOfCentralDirectory(buffer: Buffer): number {
  // The record is 22 bytes plus an optional comment of up to 64 KB.
  const earliest = Math.max(0, buffer.length - 22 - 0xffff);
  for (let offset = buffer.length - 22; offset >= earliest; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) return offset;
  }
  throw new Error("Not a ZIP archive: no end-of-central-directory record");
}

/** Lists the archive's entries. */
export function readZipEntries(buffer: Buffer): ZipEntry[] {
  const eocd = findEndOfCentralDirectory(buffer);

  if (
    eocd >= 20 &&
    buffer.readUInt32LE(eocd - 20) === ZIP64_EOCD_LOCATOR_SIGNATURE
  ) {
    throw new Error(
      "ZIP64 archives are not supported. Extract the archive manually and pass --dir."
    );
  }

  const entryCount = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);

  const entries: ZipEntry[] = [];
  for (let i = 0; i < entryCount; i += 1) {
    if (buffer.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
      throw new Error(`Corrupt ZIP central directory at byte ${String(offset)}`);
    }

    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);

    entries.push({
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

/**
 * Decompresses one entry.
 *
 * Sizes come from the central directory rather than the local header: entries
 * written with a streaming data descriptor leave the local header's sizes zeroed.
 */
export function readZipEntry(buffer: Buffer, entry: ZipEntry): Buffer {
  const header = entry.localHeaderOffset;
  if (buffer.readUInt32LE(header) !== LOCAL_SIGNATURE) {
    throw new Error(`Corrupt ZIP local header for "${entry.name}"`);
  }

  const flags = buffer.readUInt16LE(header + 6);
  if ((flags & 0x1) !== 0) {
    throw new Error(`"${entry.name}" is encrypted`);
  }

  const nameLength = buffer.readUInt16LE(header + 26);
  const extraLength = buffer.readUInt16LE(header + 28);
  const start = header + 30 + nameLength + extraLength;
  const data = buffer.subarray(start, start + entry.compressedSize);

  if (entry.compressionMethod === METHOD_STORED) return Buffer.from(data);
  if (entry.compressionMethod === METHOD_DEFLATED) return inflateRawSync(data);

  throw new Error(
    `"${entry.name}" uses unsupported compression method ${String(
      entry.compressionMethod
    )}`
  );
}

/**
 * Finds an entry by file name, ignoring directory prefixes.
 *
 * FDC archives nest their CSVs under a release-dated folder whose name changes
 * every release, so matching on the base name is the stable option.
 */
export function findZipEntry(
  entries: ZipEntry[],
  fileName: string
): ZipEntry | null {
  const target = fileName.toLowerCase();
  return (
    entries.find((entry) => {
      const base = entry.name.split("/").pop()?.toLowerCase();
      return base === target;
    }) ?? null
  );
}
