// thumbCluster.ts
// Canonical TypeScript types for thumb-cluster.json: the schema IS this type, as
// `lykillBoard.ts` is for lykill-board.json. Files live at `assets/thumb_clusters/<id>/thumb-cluster.json`.
//
// A cluster file is a COPY: a board keeps its own thumb cluster in its own file, and a cluster file never
// changes a board. Each hand holds the rigid shape the thumb pose places (`ThumbClusterShape`): the primary
// key and every key's FULL pose in the primary key's frame, plus each key's size and legend, and what it holds.
//
// A key holds a part as a board key does: `kind`, `part` and `socket` exactly as `LykillSwitch`
// has them, absent for a key that holds the board's switch. An encoder is a key holding that part, in
// the same list, posed and placed like any key; the primary may be one.
//
// Coordinates: mm, right-handed, Z-up, in the primary key's frame (its own pose is the identity). A key's
// rotation is the board file's pose contract, `R = Rz(rotationDeg) * Ry(tiltYDeg) * Rx(tiltXDeg)`, about the
// key's own centre. Plain data, no THREE objects.
//
// Strictly zero emojis. 100% strict TypeScript.

import type { ThumbClusterShape, ThumbClusterShapeKey } from './thumbCluster.shape';
import type { LykillSwitch } from './lykillBoard';

export type ThumbClusterHandSide = 'left' | 'right';

/** One key of a cluster: its pose in the primary key's frame, its size, its legend and the part it holds (`kind`,
 * `part`, `socket`: a board key's fields, `LykillSwitch`; absent, the board's switch). */
interface ThumbClusterKey extends ThumbClusterShapeKey, Pick<LykillSwitch, 'kind' | 'part' | 'socket'> {
  /** Width in key units, as a board switch states it (`LykillSwitch.unitWidth`). */
  unitWidth: number;
  /** Height in key units, as a board switch states it (`LykillSwitch.unitHeight`). */
  unitHeight: number;
  /** The key's legend; empty when it has none. */
  legend: string;
}

/** One hand's cluster: a `ThumbClusterShape` whose keys also carry size and legend. The primary key is one
 * of `keys` and sits at the identity pose. */
export interface ThumbClusterHand extends ThumbClusterShape {
  keys: ThumbClusterKey[];
}

/** A thumb cluster file. `id` is its folder's name; `name` is free text. A hand may be absent (a board saved with
 * thumb keys on one hand only). A field of no kind named here is refused at load.
 * `builtIn` marks a style the app ships: it is offered under Built-in Styles and is never written over; a file
 * saved from a board (Save As Thumb Cluster) never carries it. */
export interface ThumbClusterFile {
  id: string;
  name: string;
  builtIn?: boolean;
  hands: Partial<Record<ThumbClusterHandSide, ThumbClusterHand>>;
}
