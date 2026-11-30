/**
 * `virtual:smid-index`: the Craft tab's picker records, made by `vite.smidIndex.ts` when Vite builds the module (one
 * read of each craft file on the Node side), so the browser lists the crafts without loading any of them.
 */
declare module 'virtual:smid-index' {
  export interface SmidIndexRecord {
    /** The craft's folder name under `assets/smid/`. */
    id: string;
    /** The file's `name`; the id where the file states none. */
    name: string;
    /** The file's `kind`; null where it cannot be read, and the file is refused when opened. */
    kind: import('../types/lykillSmid').LykillSmidKind | null;
    /** Why the kind could not be read, where it could not; absent on a readable file. */
    fault?: string;
  }
  export const smidIndex: ReadonlyArray<SmidIndexRecord>;
}
