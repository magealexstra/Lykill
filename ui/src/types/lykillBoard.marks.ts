// lykillBoard.marks.ts
// The board file's records of the markup tool: the import's marks the user named or assigned, the marks the user made,
// and the names the user gave pads.

import type { LykillSide } from './lykillBoard.side';

/** What a mounting hole record is used for (`LykillBoard.geometry.mountingHoles`): the one reader of a hole's use. */
export type LykillHoleUse = 'board-mount' | 'cover-mount';

/**
 * What a mark is assigned as, when it is no part: `board-mount`, the file's board-mount hole (the engines build the
 * column to it); `standoff`, a word on the record alone (the user cuts the faceplate hole with the Cutter);
 * `cover-mount`, the file's cover-mount hole; `unused`, the mark set aside. The two hole uses are the strings a hole
 * record holds (`LykillHoleUse`), so one reader serves both.
 *
 * A mark's assignment is a part (the part records, `LykillPartRecord.footprint`) or a `use`. A mark with neither is
 * UNASSIGNED and dirty, whatever its name: the markup tool's "Left to mark" count reads exactly that.
 */
export type LykillMarkUse = LykillHoleUse | 'standoff' | 'unused';

/** The uses a mark takes, in the order the Assign drop-down lists them. */
export const LYKILL_MARK_USES = ['board-mount', 'standoff', 'cover-mount', 'unused'] as const satisfies ReadonlyArray<LykillMarkUse>;

/**
 * A mark of a PCB board's import the user decided on in the markup tool (`LykillBoard.marks`): a footprint or a hole of
 * the board's njosn on one half, by its njosn id (a twin on the mirrored half names the same id), with the name the
 * user gave it and what the user assigned it as (`use`, see `LykillMarkUse`; `unused` sets it aside: no part takes its
 * record, a mark the user made from its items takes the part instead). The import's own record is never edited. A part
 * on a footprint is the part's record (`LykillPartRecord.footprint`), a built hole the hole's
 * (`geometry.mountingHoles`, whose `use` the save writes from the mark's mount use); this record holds the name and the
 * use alone, and a record with neither is not written.
 */
export interface LykillMarkRecord {
  side: LykillSide;
  njosn: string;
  name?: string;
  use?: LykillMarkUse;
}

/**
 * A mark the user made from pads and holes of the board's njosn (`LykillBoard.userMarks`): a footprint of the user's on
 * one half (the members of a half the njosn does not draw are its mirror's: a chiral part takes other pads on a mirrored
 * half, so each half's mark is made from its own picks). It draws as the hull of its members, and a part stands on it
 * by its `id` on its half (`LykillPartRecord.footprint`), placed by the part's pins matched to the members
 * (`mountToWall.pcbSeat.ts`).
 */
export interface LykillUserMarkRecord {
  /** Its id, which no footprint, pad or hole of the njosn and no other mark has. */
  id: string;
  side: LykillSide;
  name: string;
  /** The njosn pads (`<footprint>.p<n>`, the n-th of the footprint's pads from 1) and holes it is made of. */
  members: string[];
  /** The face of the PCB it is drawn and picked on; absent: its first member's footprint's face. */
  face?: 'front' | 'back';
  /** What the mark is assigned as where it takes no part (`LykillMarkUse`). Absent with no part on it: unassigned. */
  use?: LykillMarkUse;
  /** Set: a part on it stands a half turn from its fit, where the members' pattern is the same so turned. */
  flip?: true;
}

/**
 * The name the user gave one pad of the njosn (`LykillBoard.padNames`): the half, the pad's id (`<footprint>.p<n>`) and
 * the name, not empty. The list holds the named pads only; a pad given no name, or whose name was taken off, has no
 * record.
 */
export interface LykillPadNameRecord {
  side: LykillSide;
  padId: string;
  name: string;
}
