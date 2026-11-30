// lykillNjosn.ts
// The lykill-njosn.json schema: these types are it. The file sits beside a PCB board's lykill-board.json and holds
// the PCB as its KiCad file has it. The import writes it, the app reads it, nobody edits it by hand; it holds
// nothing a user decided or changed. A board with no PCB has none.
//
// Coordinates: the board file's own (right-handed, Z-up, mm, the body's origin, flat plane), so an item here and
// the board file's record of it share a place. It holds the half the KiCad file draws and no mirror.
//
// Every item has an `id`, unique in the file and stable between imports of one KiCad file: a footprint's is its
// KiCad reference (a repeated reference takes `#2`, `#3` in the file's order), a hole's is its footprint's id and
// the hole's number on it (`J1.h2`), a cut-out's is `cut` and its number. The board file points here by these ids.

import type { LykillSide } from './lykillBoard.side';

/** Where the file was read from, so a changed source is known. */
interface NjosnSource {
  /** The KiCad PCB file's name, as it stands in the board's folder. */
  kicadFile: string;
  /** The SHA-256 of that file's bytes, hex. */
  sha256: string;
  /** When it was read, ISO 8601. */
  readAt: string;
  /** The title block, each as written; absent when the file leaves it empty. */
  title?: string;
  revision?: string;
  date?: string;
  /** The KiCad point (its mm, y down) that is this file's origin. */
  origin: [number, number];
}

/** A cut-out inside the outline. A round one is a milled hole. */
interface NjosnCutout {
  id: string;
  /** Present on a round cut-out: its centre and size. */
  round?: { x: number; y: number; diameterMm: number };
  /** The cut-out's own closed line; on a round one, the circle as the file draws it. */
  points: [number, number][];
}

/** The board's edge: the outline of the drawn body and every cut-out inside it. */
interface NjosnEdge {
  outline: [number, number][];
  cutouts: NjosnCutout[];
}

/** A footprint, as the file has it. */
interface NjosnFootprint {
  id: string;
  /** The reference, library name and value exactly as written. */
  reference: string;
  library: string;
  value: string;
  description?: string;
  /** The face of the board it is placed on. */
  face: 'front' | 'back';
  x: number;
  y: number;
  rotationDeg: number;
  /** The box it covers on the board: min x, min y, max x, max y. What overlaps what is read from these. */
  box: [number, number, number, number];
}

/** A drilled hole. Every one belongs to a footprint. */
interface NjosnHole {
  id: string;
  /** The id of the footprint it belongs to. */
  footprint: string;
  x: number;
  y: number;
  /** A round hole's size; a slot's width. */
  diameterMm: number;
  /** Present on a slot: its length end to end and the turn of its long axis. */
  slot?: { lengthMm: number; rotationDeg: number };
  plated: boolean;
}

/** A pad of a key, a diode, a controller or a part: where it is and the net it is on. The matrix is wired through these. */
interface NjosnPad {
  /** The pad's own name on the footprint ("1", "RAW", "B+"), as written. */
  name: string;
  x: number;
  y: number;
  /** The net it is on, as written; absent when it is on none. */
  net?: string;
}

/** A switch's place in the key matrix, read from the nets. */
interface NjosnMatrixCell {
  row: number;
  col: number;
}

/**
 * One wire of a key: the net on one of the key's pads, the diode that net runs through and the net beyond it
 * when there is one, and the controller pins the wire ends on (`<controller id>:<pad name>`; none when the wire
 * reaches no controller on this PCB). Read from the pads' nets alone.
 */
interface NjosnWire {
  net: string;
  through?: string;
  to?: string;
  pins: string[];
}

/** What the import took a footprint to be. A `built-in` controller is a chip soldered to the board: the wiring ends on
 * its pins, and no bay is drawn for it. */
type NjosnFootprintCategory =
  | 'key'
  | 'controller'
  | 'built-in'
  | 'part'
  | 'hole'
  | 'diode'
  | 'light'
  | 'test-point'
  | 'other';

/** What the import took a hole to be. Only a hole of a hole footprint can be a mount. */
type NjosnHoleCategory = 'board-mount' | 'cover-mount' | 'part-peg' | 'break-away' | 'unknown';

/** How a conclusion was reached: the file names it, or its shape or place says it. */
type NjosnDecidedBy = 'named' | 'geometry';

/** The import's conclusion about one footprint or one hole. Its opinion, kept apart from the facts above. */
interface NjosnConclusion<Category extends string> {
  category: Category;
  by: NjosnDecidedBy;
  /** One short line: the name matched, or the measurement that decided it. */
  why: string;
  /** On a footprint that shares its place with others: the ids of those others. Nothing is chosen between them. */
  overlaps?: string[];
}

/** The import's conclusions, by item id. */
interface NjosnConclusions {
  footprints: Record<string, NjosnConclusion<NjosnFootprintCategory>>;
  /** Every drilled hole, and every round cut-out of the edge (a milled hole), by its id. */
  holes: Record<string, NjosnConclusion<NjosnHoleCategory>>;
}

export interface LykillNjosn {
  /** The id of the board this file belongs to. */
  boardId: string;
  source: NjosnSource;
  /** The half the KiCad file draws. */
  side: LykillSide;
  edge: NjosnEdge;
  footprints: NjosnFootprint[];
  holes: NjosnHole[];
  /** The pads of each key, diode, controller and part footprint, by footprint id. */
  pads: Record<string, NjosnPad[]>;
  /** The matrix cell of each switch footprint whose nets name a row and a column, by footprint id. */
  matrix: Record<string, NjosnMatrixCell>;
  /** The matrix wiring: each key's wires, by key footprint id. */
  wiring: Record<string, NjosnWire[]>;
  concluded: NjosnConclusions;
}
