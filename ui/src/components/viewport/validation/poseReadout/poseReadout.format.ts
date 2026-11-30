/**
 * poseReadout.format.ts -- the pose readout's one text.
 *
 * `buildPoseBlock` reads the key nodes (never solves: no pose, no geometry, no worker call). `poseTextOf` makes the
 * text, with the deltas against a held block when one is given; `poseTextToString` joins it for the clipboard. The
 * panel prints the lines of the same `PoseText`, so the three readers never drift.
 *
 * Units: mm to 0.001, degrees to 0.01. Rows sort by half, then finger columns pinky side to pointer side
 * (`chainOrder`) and row from home, thumbs after, neither keys last. Cells are fixed width; the id cell grows to the
 * longest id of the block so the monospace paste lines up.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import type { LykillSwitch } from '@/types/lykillBoard';
import { chainOrder } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import { poseLimitsOf } from '@/components/viewport/boardWellPose/boardWellPose.trace';
import type {
  PoseBlock, PoseChange, PoseHeader, PoseKeyKind, PoseNumbers, PoseRow, PoseText, PoseTextOptions, PoseTextRow,
} from './poseReadout.types';
import { wrappedDeg } from '@/data/wrappedDeg';
import { fixed, RAD_TO_DEG, cell, num, MIN_ID_WIDTH, poseTraceLines } from './poseReadout.trace';

/** A switch moved when any position number changed by more than this, mm. */
const POSE_MOVED_MM = 0.001;
/** ... or any angle by more than this, degrees. */
const POSE_MOVED_DEG = 0.01;
const KIND_ORDER: Record<PoseKeyKind, number> = { finger: 0, thumb: 1, neither: 2 };

function signed(value: number, digits: number): string {
  const text = fixed(value, digits);
  return Number(text) === 0 || text.startsWith('-') ? text : `+${text}`;
}

function rowOfNode(node: KeyNode, flat: LykillSwitch | undefined): PoseRow {
  const cell = node.matrixCell;
  const column = cell?.column ?? node.anatomicalCol;
  const kind: PoseKeyKind = node.isThumb ? 'thumb' : column ? 'finger' : 'neither';
  return {
    id: node.keyId,
    half: node.side,
    kind,
    column: kind === 'thumb' ? 'thumb' : (column ?? 'neither'),
    chain: kind === 'finger' ? (chainOrder(column) ?? null) : null,
    rowFromHome: kind === 'finger' && cell ? cell.rowFromHome : null,
    flatX: flat ? flat.x : null,
    flatY: flat ? flat.y : null,
    x: node.position[0],
    y: node.position[1],
    z: node.position[2],
    pitchDeg: node.rotation[0] * RAD_TO_DEG,
    rollDeg: node.rotation[1] * RAD_TO_DEG,
    yawDeg: node.rotation[2] * RAD_TO_DEG,
    added: node.userAdded === true,
    unseated: node.unseated === true,
    stock: node.stock === true,
    stored: node.storedPose === true,
    atLimit: poseLimitsOf(node.poseTrace).length > 0,
    trace: node.poseTrace ?? null,
  };
}

/** The block's row order: half, then finger / thumb / neither, then column order, then row from home, then id. */
function comparePoseRows(a: PoseRow, b: PoseRow): number {
  if (a.half !== b.half) return a.half === 'left' ? -1 : 1;
  if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
  if (a.kind === 'finger') {
    const chain = (a.chain ?? 0) - (b.chain ?? 0);
    if (chain !== 0) return chain;
    const row = (a.rowFromHome ?? 0) - (b.rowFromHome ?? 0);
    if (row !== 0) return row;
  }
  return a.id.localeCompare(b.id, undefined, { numeric: true });
}

/** Reads the nodes into a block. The nodes are not touched. */
export function buildPoseBlock(
  nodes: ReadonlyArray<KeyNode>,
  fileSwitches: ReadonlyArray<LykillSwitch> | undefined,
  header: PoseHeader,
): PoseBlock {
  const flatById = new Map<string, LykillSwitch>();
  for (const s of fileSwitches ?? []) flatById.set(s.id, s);
  const rows = nodes.map((n) => rowOfNode(n, flatById.get(n.keyId))).sort(comparePoseRows);
  return { header, rows };
}

/** The deltas of a row against the held row of the same switch (held to current). */
function deltaOf(current: PoseNumbers, held: PoseNumbers): PoseNumbers {
  return {
    x: current.x - held.x,
    y: current.y - held.y,
    z: current.z - held.z,
    pitchDeg: wrappedDeg(current.pitchDeg - held.pitchDeg),
    rollDeg: wrappedDeg(current.rollDeg - held.rollDeg),
    yawDeg: wrappedDeg(current.yawDeg - held.yawDeg),
  };
}

function hasMoved(d: PoseNumbers): boolean {
  return Math.abs(d.x) > POSE_MOVED_MM || Math.abs(d.y) > POSE_MOVED_MM || Math.abs(d.z) > POSE_MOVED_MM
    || Math.abs(d.pitchDeg) > POSE_MOVED_DEG || Math.abs(d.rollDeg) > POSE_MOVED_DEG || Math.abs(d.yawDeg) > POSE_MOVED_DEG;
}

/** The header lines, one per input, in the plate check's label order. */
function headerLines(header: PoseHeader): string[] {
  return [
    `board    ${header.boardId}`,
    `hand     ${header.handSize}`,
    `tent     ${header.tentDeg ?? 'none (flat)'}`,
    `tilt     ${header.tiltDeg ?? 'none (flat)'}`,
    `engine   ${header.engine}`,
  ];
}

/** The held block's inputs on one line, so Medium held against Large reads as such. */
function heldLine(header: PoseHeader): string {
  return `held     board ${header.boardId} hand ${header.handSize} tent ${header.tentDeg ?? 'none'} `
    + `engine ${header.engine}`;
}

/** One printed line: the id, half, column and row, the flat place, the posed numbers, the deltas, the tags. */
function lineOf(
  row: PoseRow, idWidth: number, delta: PoseNumbers | null, showDeltaCells: boolean, tags: string[],
): string {
  const rowText = row.rowFromHome === null ? '-' : String(row.rowFromHome);
  const parts = [
    cell(row.id, idWidth), cell(row.half, 5), cell(row.column, 16), num(rowText, 3),
    num(row.flatX === null ? '-' : fixed(row.flatX, 3), 9), num(row.flatY === null ? '-' : fixed(row.flatY, 3), 9),
    num(fixed(row.x, 3), 9), num(fixed(row.y, 3), 9), num(fixed(row.z, 3), 9),
    num(fixed(row.pitchDeg, 2), 8), num(fixed(row.rollDeg, 2), 8), num(fixed(row.yawDeg, 2), 8),
  ];
  if (showDeltaCells) {
    parts.push(...(delta
      ? [signed(delta.x, 3), signed(delta.y, 3), signed(delta.z, 3)].map((t) => num(t, 8))
        .concat([signed(delta.pitchDeg, 2), signed(delta.rollDeg, 2), signed(delta.yawDeg, 2)].map((t) => num(t, 7)))
      : [' '.repeat(8), ' '.repeat(8), ' '.repeat(8), ' '.repeat(7), ' '.repeat(7), ' '.repeat(7)]));
  }
  return `${parts.join(' ')} ${tags.join(' ')}`.trimEnd();
}

function columnsLine(idWidth: number, withDeltas: boolean): string {
  const parts = [
    cell('id', idWidth), cell('half', 5), cell('column', 16), num('row', 3),
    num('flat_x', 9), num('flat_y', 9), num('x', 9), num('y', 9), num('z', 9),
    num('pitch', 8), num('roll', 8), num('yaw', 8),
  ];
  if (withDeltas) {
    parts.push(num('dx', 8), num('dy', 8), num('dz', 8), num('dpitch', 7), num('droll', 7), num('dyaw', 7));
  }
  return `${parts.join(' ')} tags`;
}

function rowTags(row: PoseRow, change: PoseChange | null): string[] {
  const tags: string[] = [];
  if (change && change !== 'same') tags.push(change);
  if (row.added) tags.push('added');
  if (row.unseated) tags.push('unseated');
  if (row.stock) tags.push('stock');
  if (row.stored) tags.push('stored');
  if (row.atLimit) tags.push('atLimit');
  return tags;
}

/**
 * The one text. With a held block, each switch also carries its deltas against the held numbers (a moved one tagged
 * `moved`, an unchanged one with blank delta cells), a switch only in the current block `new`, one only in the held
 * block `gone` (printed with the held numbers).
 */
export function poseTextOf(current: PoseBlock, held: PoseBlock | null, options: PoseTextOptions = {}): PoseText {
  const heldById = new Map<string, PoseRow>();
  for (const r of held?.rows ?? []) heldById.set(r.id, r);
  const currentIds = new Set(current.rows.map((r) => r.id));
  const gone = held ? held.rows.filter((r) => !currentIds.has(r.id)) : [];
  const ordered = [...current.rows, ...gone].sort(comparePoseRows);
  const idWidth = Math.max(MIN_ID_WIDTH, ...ordered.map((r) => r.id.length));
  // A current switch's stage lines when asked (a gone one has no current record).
  const traceOf = (row: PoseRow): string[] => (
    options.trace === true || (options.trace instanceof Set && options.trace.has(row.id))
      ? poseTraceLines(row.id, row.trace ?? undefined, idWidth)
      : []
  );

  const rows: PoseTextRow[] = ordered.map((row) => {
    if (!held) {
      return { keyId: row.id, change: null, text: lineOf(row, idWidth, null, false, rowTags(row, null)), trace: traceOf(row) };
    }
    if (!currentIds.has(row.id)) {
      return { keyId: null, change: 'gone', text: lineOf(row, idWidth, null, true, rowTags(row, 'gone')), trace: [] };
    }
    const before = heldById.get(row.id);
    if (!before) {
      return { keyId: row.id, change: 'new', text: lineOf(row, idWidth, null, true, rowTags(row, 'new')), trace: traceOf(row) };
    }
    const delta = deltaOf(row, before);
    const change: PoseChange = hasMoved(delta) ? 'moved' : 'same';
    return {
      keyId: row.id, change,
      text: lineOf(row, idWidth, change === 'moved' ? delta : null, true, rowTags(row, change)),
      trace: traceOf(row),
    };
  });

  return {
    header: held ? [...headerLines(current.header), heldLine(held.header)] : headerLines(current.header),
    columns: columnsLine(idWidth, held !== null),
    rows,
  };
}

/** The text as the clipboard gets it: each switch's stage lines (when the text carries them) under its line, indented
 * as the plate check indents them. */
export function poseTextToString(text: PoseText): string {
  return [...text.header, text.columns, ...text.rows.flatMap((r) => [r.text, ...r.trace.map((t) => `  ${t}`)])].join('\n');
}
