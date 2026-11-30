/**
 * poseReadout.types.ts -- the data the `[ POSE ]` entry reads, holds and prints.
 *
 * A block is the header (the pose's inputs) and one row per switch, read off the key nodes the viewport already
 * has. Nothing here is solved: every number is a node's own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import type { LykillSwitch } from '@/types/lykillBoard';
import type { PoseStageRecord } from '@/types/keyboardTypes.poseStages';

/** The pose's inputs, as the label line of the plate check names them (hand, tent, tilt), then the engine. */
export interface PoseHeader {
  boardId: string;
  handSize: string;
  /** The welled engine's tent; null on a flat board, which has none. */
  tentDeg: number | null;
  /** The welled engine's tilt; null on a flat board. */
  tiltDeg: number | null;
  /** The sculpted engine's version when the sculpted engine builds the board, else `flat`. */
  engine: string;
}

/** A finger key, a thumb key, or a key the assignment gives no finger. */
export type PoseKeyKind = 'finger' | 'thumb' | 'neither';

/** One switch's posed numbers: mm and degrees, unrounded. */
export interface PoseNumbers {
  x: number;
  y: number;
  z: number;
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
}

export interface PoseRow extends PoseNumbers {
  id: string;
  half: 'left' | 'right';
  kind: PoseKeyKind;
  /** The finger column's name, `thumb` or `neither`. */
  column: string;
  /** The column's place in the chain, pinky side (negative) to pointer side; null off the chain. */
  chain: number | null;
  /** The row counted from the column's home key; null on a thumb, a neither key, and a finger key with no assignment cell. */
  rowFromHome: number | null;
  /** The board file's switch place, mm; null on a key the file does not have (an added one). */
  flatX: number | null;
  flatY: number | null;
  added: boolean;
  /** The key has no seat in the board's welled seat list (`KeyNode.unseated`): posed from its flat seat. */
  unseated: boolean;
  stock: boolean;
  stored: boolean;
  atLimit: boolean;
  /** The key's stage record as the pose wrote it (`KeyNode.poseTrace`); null when it has none. */
  trace: PoseStageRecord | null;
}

export interface PoseBlock {
  header: PoseHeader;
  rows: PoseRow[];
}

/** What the viewport hands the entry: the shown nodes of both halves and the board file's switches. */
export interface PoseReadoutSource {
  nodes: ReadonlyArray<KeyNode>;
  fileSwitches?: ReadonlyArray<LykillSwitch>;
}

/** A switch's change against the held block. */
export type PoseChange = 'same' | 'moved' | 'new' | 'gone';

/** One printed line: the switch it belongs to (null on a gone one: nothing to select) and its change. */
export interface PoseTextRow {
  keyId: string | null;
  change: PoseChange | null;
  text: string;
  /** The switch's stage lines (`poseTraceLines`) when the text was asked for them; else empty. */
  trace: string[];
}

/** What `poseTextOf` prints beyond the block: the stage lines of every switch (`true`) or of the switches named. */
export interface PoseTextOptions {
  trace?: boolean | ReadonlySet<string>;
}

/** The one text: header lines, the column line, one line per switch. The panel, the clipboard and the dev API's `sendPose` print this. */
export interface PoseText {
  header: string[];
  columns: string;
  rows: PoseTextRow[];
}
