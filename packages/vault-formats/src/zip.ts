/** Minimal zero-dependency ZIP reader & store-mode writer for 1Password .1pux archives. */

import { crc32, inflateRaw, writeStoredZip, ZipLimitError } from "@r5industries/zip";

const MAX_ZIP_ENTRIES = 10_000;
const MAX_ZIP_ENTRY_SIZE = 128 * 1024 * 1024;
const MAX_ZIP_TOTAL_SIZE = 256 * 1024 * 1024;

interface ZipEntryDescriptor {
  name: string;
  method: number;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  dataStart: number;
}

export function isZipBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

async function inflateRawBytes(compressed: Uint8Array, maxOutputSize: number): Promise<Uint8Array> {
  try {
    return await inflateRaw(compressed, maxOutputSize);
  } catch (error) {
    if (error instanceof ZipLimitError) {
      throw new Error("ZIP entry exceeds the maximum supported uncompressed size.");
    }
    throw error;
  }
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

/**
 * Entry names are UTF-8 when general-purpose flag bit 11 is set. Legacy archives (CP437/Latin-1
 * names, no flag) are decoded byte-per-char instead of being rejected as invalid UTF-8.
 */
function decodeEntryName(bytes: Uint8Array, flags: number): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (error) {
    if ((flags & 0x0800) !== 0) throw error;
    return Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  }
}

function parseZipEntries(bytes: Uint8Array): ZipEntryDescriptor[] {
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06 &&
      i + 22 + readUint16LE(bytes, i + 20) === bytes.length
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1 || eocdOffset + 22 > bytes.length) {
    throw new Error("Invalid ZIP archive: missing End of Central Directory.");
  }

  const diskNumber = readUint16LE(bytes, eocdOffset + 4);
  const centralDisk = readUint16LE(bytes, eocdOffset + 6);
  const diskEntries = readUint16LE(bytes, eocdOffset + 8);
  const totalEntries = readUint16LE(bytes, eocdOffset + 10);
  const centralSize = readUint32LE(bytes, eocdOffset + 12);
  const centralOffset = readUint32LE(bytes, eocdOffset + 16);
  const commentLength = readUint16LE(bytes, eocdOffset + 20);
  if (
    diskNumber !== 0 ||
    centralDisk !== 0 ||
    diskEntries !== totalEntries ||
    totalEntries === 0xffff ||
    centralSize === 0xffffffff ||
    centralOffset === 0xffffffff ||
    eocdOffset + 22 + commentLength !== bytes.length ||
    totalEntries > MAX_ZIP_ENTRIES ||
    centralOffset + centralSize > eocdOffset
  ) {
    throw new Error("Invalid or unsupported ZIP archive structure.");
  }

  const entries: ZipEntryDescriptor[] = [];
  const names = new Set<string>();
  let pos = centralOffset;
  let totalUncompressed = 0;
  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > centralOffset + centralSize || readUint32LE(bytes, pos) !== 0x02014b50) {
      throw new Error("Invalid ZIP central directory header.");
    }
    const flags = readUint16LE(bytes, pos + 8);
    const method = readUint16LE(bytes, pos + 10);
    const crc = readUint32LE(bytes, pos + 16);
    const compressedSize = readUint32LE(bytes, pos + 20);
    const uncompressedSize = readUint32LE(bytes, pos + 24);
    const nameLen = readUint16LE(bytes, pos + 28);
    const extraLen = readUint16LE(bytes, pos + 30);
    const commentLen = readUint16LE(bytes, pos + 32);
    const localHeaderOffset = readUint32LE(bytes, pos + 42);
    const nextPos = pos + 46 + nameLen + extraLen + commentLen;
    if (nextPos > centralOffset + centralSize || localHeaderOffset + 30 > bytes.length) {
      throw new Error("Invalid ZIP entry bounds.");
    }
    if ((flags & 1) !== 0 || (flags & 0x40) !== 0) {
      throw new Error("Encrypted ZIP entries are not supported.");
    }
    if (
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      uncompressedSize > MAX_ZIP_ENTRY_SIZE ||
      compressedSize > bytes.length
    ) {
      throw new Error("ZIP entry exceeds the maximum supported size.");
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_ZIP_TOTAL_SIZE) {
      throw new Error("ZIP archive exceeds the maximum supported uncompressed size.");
    }

    const name = decodeEntryName(bytes.subarray(pos + 46, pos + 46 + nameLen), flags);
    if (names.has(name)) throw new Error(`Duplicate ZIP entry name: "${name}".`);
    names.add(name);

    const local = localHeaderOffset;
    if (readUint32LE(bytes, local) !== 0x04034b50) {
      throw new Error(`Invalid ZIP local header for "${name}".`);
    }
    const localFlags = readUint16LE(bytes, local + 6);
    const localMethod = readUint16LE(bytes, local + 8);
    const localNameLen = readUint16LE(bytes, local + 26);
    const localExtraLen = readUint16LE(bytes, local + 28);
    const dataStart = local + 30 + localNameLen + localExtraLen;
    if (
      localFlags !== flags ||
      localMethod !== method ||
      dataStart + compressedSize > centralOffset ||
      decodeEntryName(bytes.subarray(local + 30, local + 30 + localNameLen), localFlags) !== name
    ) {
      throw new Error(`Invalid ZIP entry data bounds for "${name}".`);
    }
    entries.push({ name, method, crc, compressedSize, uncompressedSize, dataStart });
    pos = nextPos;
  }
  if (pos !== centralOffset + centralSize) throw new Error("Invalid ZIP central directory size.");
  return entries;
}

function validateEntryBytes(entry: ZipEntryDescriptor, data: Uint8Array): Uint8Array {
  if (data.length !== entry.uncompressedSize || crc32(data) !== entry.crc) {
    throw new Error(`Corrupt ZIP entry "${entry.name}": size or CRC check failed.`);
  }
  return data;
}

/** Synchronously read stored (method 0) entries from a ZIP archive; throws if compressed. */
const syncEntryCache = new WeakMap<Uint8Array, Map<string, Uint8Array>>();

export function readZipEntriesSync(bytes: Uint8Array): Map<string, Uint8Array> {
  // Adapters probe the same archive several times (detect, parse, attributes); inflate it once.
  const cached = syncEntryCache.get(bytes);
  if (cached) return cached;
  const entries = new Map<string, Uint8Array>();
  for (const entry of parseZipEntries(bytes)) {
    const rawSlice = bytes.subarray(entry.dataStart, entry.dataStart + entry.compressedSize);
    if (entry.method === 0) {
      entries.set(entry.name, validateEntryBytes(entry, rawSlice));
    } else if (entry.method === 8) {
      // Try Node/Bun zlib if available synchronously
      const globalRequire = (
        globalThis as { process?: { getBuiltinModule?: (m: string) => unknown } }
      ).process?.getBuiltinModule;
      if (typeof globalRequire === "function") {
        const zlib = globalRequire("zlib") as {
          inflateRawSync: (b: Uint8Array, options: { maxOutputLength: number }) => Uint8Array;
        };
        let inflated: Uint8Array;
        try {
          inflated = zlib.inflateRawSync(rawSlice, {
            maxOutputLength: Math.min(entry.uncompressedSize + 1, MAX_ZIP_ENTRY_SIZE),
          });
        } catch {
          throw new Error(`Corrupt ZIP entry "${entry.name}": decompression failed or too large.`);
        }
        entries.set(entry.name, validateEntryBytes(entry, new Uint8Array(inflated)));
      } else {
        throw new Error(`Compressed ZIP entry "${entry.name}" requires async decompression.`);
      }
    } else {
      throw new Error(`Unsupported ZIP compression method ${entry.method} for "${entry.name}".`);
    }
  }

  syncEntryCache.set(bytes, entries);
  return entries;
}

/** Async ZIP reader supporting both Store (0) and Deflate (8) in browsers and Node/Bun. */
export async function readZipEntries(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const entries = new Map<string, Uint8Array>();
  for (const entry of parseZipEntries(bytes)) {
    const rawSlice = bytes.subarray(entry.dataStart, entry.dataStart + entry.compressedSize);
    if (entry.method === 0) {
      entries.set(entry.name, validateEntryBytes(entry, rawSlice));
    } else if (entry.method === 8) {
      const inflated = await inflateRawBytes(rawSlice, entry.uncompressedSize);
      entries.set(entry.name, validateEntryBytes(entry, inflated));
    } else {
      throw new Error(`Unsupported ZIP compression method ${entry.method} for "${entry.name}".`);
    }
  }
  return entries;
}

/** Create a valid Store-mode (uncompressed) ZIP archive from named UTF-8/binary entries. */
export function createZipArchive(files: Record<string, string | Uint8Array>): Uint8Array {
  const encoder = new TextEncoder();
  let offset = 0;

  const entries = Object.entries(files);
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error("ZIP archive exceeds the maximum supported entry count.");
  }
  let totalUncompressed = 0;
  let directorySize = 0;
  const checked = entries.map(([name, content]) => {
    const nameLength = encoder.encode(name).length;
    const data = typeof content === "string" ? encoder.encode(content) : content;
    totalUncompressed += data.length;
    if (
      nameLength === 0 ||
      nameLength > 0xffff ||
      data.length > MAX_ZIP_ENTRY_SIZE ||
      totalUncompressed > MAX_ZIP_TOTAL_SIZE ||
      offset + data.length + 30 + nameLength > 0xffffffff
    ) {
      throw new Error("ZIP archive exceeds the maximum supported size.");
    }
    offset += 30 + nameLength + data.length;
    directorySize += 46 + nameLength;
    return { name, data };
  });
  if (offset + directorySize > 0xffffffff || entries.length > 0xffff) {
    throw new Error("ZIP archive exceeds the maximum supported ZIP32 size.");
  }
  return writeStoredZip(checked);
}
