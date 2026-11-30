/**
 * exportService -- zip. CRC-32 and the store-mode PKZIP builder, and the browser download of a blob.
 */

import type { ZipFileEntry } from './exportService.types';

// -----------------------------------------------------------------------------
// CRC-32 & Micro-ZIP Builder (Zero External Dependencies)
// -----------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCRC32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Packs text or binary entries into a standard PKZIP archive (store mode, no compression). */
export function buildZipArchive(entries: ZipFileEntry[]): Blob {
  const parts: Uint8Array[] = [];
  const centralDirEntries: Uint8Array[] = [];
  let currentOffset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
  const dosDate =
    (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

  entries.forEach((entry) => {
    const filenameBytes = new TextEncoder().encode(entry.name);
    const dataBytes =
      typeof entry.content === 'string'
        ? new TextEncoder().encode(entry.content)
        : entry.content;

    const crc = computeCRC32(dataBytes);
    const dataLen = dataBytes.length;

    // 1. Local File Header (30 bytes + name length)
    const localHeader = new Uint8Array(30 + filenameBytes.length);
    const lView = new DataView(localHeader.buffer);

    lView.setUint32(0, 0x04034b50, true); // Local header signature
    lView.setUint16(4, 20, true); // Version needed to extract (2.0)
    lView.setUint16(6, 0, true); // General purpose bit flag
    lView.setUint16(8, 0, true); // Compression method (0 = store)
    lView.setUint16(10, dosTime, true);
    lView.setUint16(12, dosDate, true);
    lView.setUint32(14, crc, true);
    lView.setUint32(18, dataLen, true); // Compressed size
    lView.setUint32(22, dataLen, true); // Uncompressed size
    lView.setUint16(26, filenameBytes.length, true);
    lView.setUint16(28, 0, true); // Extra field length
    localHeader.set(filenameBytes, 30);

    parts.push(localHeader);
    parts.push(dataBytes);

    // 2. Central Directory Header (46 bytes + name length)
    const cdHeader = new Uint8Array(46 + filenameBytes.length);
    const cdView = new DataView(cdHeader.buffer);

    cdView.setUint32(0, 0x02014b50, true); // Central directory signature
    cdView.setUint16(4, 20, true); // Version made by
    cdView.setUint16(6, 20, true); // Version needed to extract
    cdView.setUint16(8, 0, true); // Bit flag
    cdView.setUint16(10, 0, true); // Compression (0 = store)
    cdView.setUint16(12, dosTime, true);
    cdView.setUint16(14, dosDate, true);
    cdView.setUint32(16, crc, true);
    cdView.setUint32(20, dataLen, true); // Compressed size
    cdView.setUint32(24, dataLen, true); // Uncompressed size
    cdView.setUint16(28, filenameBytes.length, true);
    cdView.setUint16(30, 0, true); // Extra field length
    cdView.setUint16(32, 0, true); // Comment length
    cdView.setUint16(34, 0, true); // Disk start
    cdView.setUint16(36, 0, true); // Internal attributes
    cdView.setUint32(38, 0, true); // External attributes
    cdView.setUint32(42, currentOffset, true); // Relative offset of local header
    cdHeader.set(filenameBytes, 46);

    centralDirEntries.push(cdHeader);
    currentOffset += localHeader.length + dataLen;
  });

  const centralDirOffset = currentOffset;
  let centralDirSize = 0;
  centralDirEntries.forEach((cd) => {
    parts.push(cd);
    centralDirSize += cd.length;
  });

  // 3. End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const eView = new DataView(eocd.buffer);
  eView.setUint32(0, 0x06054b50, true); // EOCD signature
  eView.setUint16(4, 0, true); // Disk number
  eView.setUint16(6, 0, true); // Start disk
  eView.setUint16(8, entries.length, true); // Total entries on this disk
  eView.setUint16(10, entries.length, true); // Total entries
  eView.setUint32(12, centralDirSize, true); // Central directory size
  eView.setUint32(16, centralDirOffset, true); // Central directory offset
  eView.setUint16(20, 0, true); // Comment length

  parts.push(eocd);

  return new Blob(parts as BlobPart[], { type: 'application/zip' });
}

// -----------------------------------------------------------------------------
// Browser File Download
// -----------------------------------------------------------------------------

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
