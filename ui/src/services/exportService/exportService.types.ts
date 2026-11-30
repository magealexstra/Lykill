/**
 * exportService -- types. The export result contract and the zip entry shape.
 */

export interface ExportResult {
  success: boolean;
  message: string;
  files: string[];
}

export interface ZipFileEntry {
  name: string;
  content: string | Uint8Array;
}
