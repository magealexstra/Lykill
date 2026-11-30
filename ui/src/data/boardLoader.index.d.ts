/**
 * `virtual:board-index`: the board list's records, made by `vite.boardIndex.ts` when Vite builds the module (one
 * read of each board file on the Node side), so the browser lists the boards without loading any of them.
 */
declare module 'virtual:board-index' {
  import type { KeyCounts } from '@/data/boardKeyCounts';

  /** A board's credit, from its file: its name and its `catalog` block's author, repository, license and upstream
   * revision; a field the file leaves out is the empty string. */
  export interface BoardCredit {
    name: string;
    author: string;
    repoUrl: string;
    license: string;
    commitSha: string;
  }

  export interface BoardIndexRecord {
    id: string;
    /** Directory category: split, unibody, gamepad, macropad, plate. */
    category: string;
    /** `pcbs` or `layouts`. */
    tier: string;
    /** `assessCurvability` of the board file, as it stood when the index was made (a PCB-tier board is forced off by the loader). */
    curvable: boolean;
    /** The file declares `geometrySource`. */
    isPrebuilt: boolean;
    /** The file's keys and thumb keys per body, counted as a loaded board's are (`keyCountsOfFile`). */
    keyCounts: KeyCounts;
    /** Whose work the board is, for the Credits and licenses window. */
    credit: BoardCredit;
  }
  export const boardIndex: ReadonlyArray<BoardIndexRecord>;
}
