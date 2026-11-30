/**
 * boardSave.promote -- SAVE AS IS THE PROMOTE: the board as it stands becomes the board's own. The active hand's
 * cluster orientation (the cluster move's turn, the primary's own move folded in, and every per-key thumb move) is
 * folded into the board's thumb shape (its lean and its keys, `promoteHand`); the move's offsets stay as the active
 * hand's cluster delta, its turns zero. Every other set the file has is carried as it is: that hand takes the board's
 * new cluster and places it by its own pose. The math is the promote's pure core (`src/data/thumbPromote.ts`), the one
 * the conversion ran.
 *
 * THE BAKE RUNS IN THE APP, on the active hand's copy: the check needs the pose.
 *
 * THE BAKE IS CHECKED IN PLACE, by the engine itself, under the active hand: the board is posed again with the promoted
 * shape and the promoted moves, and every key (the thumb keys, and every other key, which the promote must not move)
 * must stand where it stood before the bake to 0.1 mm and 0.1 degree. A key off refuses the Save As by name; nothing
 * is written. The other hands are not checked: their clusters are meant to take the new orientation.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { LykillBoard, LykillThumbMoves } from '@/types/lykillBoard';
import type { LykillThumbShapes } from '@/types/lykillBoard.welledLayout';
import type { LykillHandSetId } from '@/types/lykillBoard.handSets';
import type { ThumbBoardAdjustments, ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';
import {
  dumpsApart, promoteHand, READ_DEG, READ_MM, readHand, withinReading, type Dump, type Move, type Shape, type Thumb,
} from '@/data/thumbPromote';
import { welledNodesOf } from './boardSave.riderMoves';
import { resolveRenderBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { seatedBoardOf } from '@/types/lykillBoard.welled';
import { flipTurnRad } from '@/components/viewport/boardWellPose';
import { thumbClusterSeatOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';

const DEG = 180 / Math.PI;

/** How a refusal of the promote names what asked for it and what it left undone: a Save As (repository), an export (site). */
const NOT_PROMOTED = __LYKILL_SITE__ ? 'was not exported as the promote' : 'was not saved as the promote';
const NOTHING_WRITTEN = __LYKILL_SITE__ ? 'nothing was exported' : 'nothing was written';

/** What the promote reads of the board as shown: the thumb shapes, each hand's thumb rows, and the rows' step. */
export interface PromoteInput {
  /** The thumb shapes as the Save writes them. */
  shapes: LykillThumbShapes;
  /** Each hand's thumb rows, as the assignment the Save writes has them. */
  rowsBySide: Partial<Record<'left' | 'right', string[][]>>;
  /** The active hand's set id. */
  activeId: LykillHandSetId;
  /** The active hand's thumb moves as the pose lays them (each file move with the user's own on top). */
  activeThumb: ThumbBoardAdjustments;
}

/** The promote's result: the shapes and the active hand's thumb moves. */
export interface Promoted {
  shapes: LykillThumbShapes;
  activeThumb: LykillThumbMoves;
}

/**
 * The half turn the welled pose lays on each key last, about its own normal, degrees, by key id: the whole half turns
 * of its welled seat's turn (`flipTurnRad`), read from the switches the pose reads (the shown board at its welled
 * seats). A key posed from a swapped-in cluster file's shape carries its full turn in the shape, and takes none.
 */
function halfTurnsOf(state: KeyboardState, board: LykillBoard): Map<string, number> {
  const seated = seatedBoardOf(resolveRenderBoard(state, board));
  return new Map(seated.switches.map((s) => [s.id, thumbClusterSeatOf(s) ? 0 : flipTurnRad(s.rotationDeg) * DEG]));
}

/** The posed keys as a dump: each key's place and turn (degrees), untented, at no board height, and its half turn. */
const dumpOf = (boardId: string, nodes: readonly KeyNode[], halfTurns: ReadonlyMap<string, number>): Dump => ({
  board: boardId,
  keys: Object.fromEntries(nodes.map((n) => [n.keyId, {
    side: n.side, position: [...n.position], rotationDeg: n.rotation.map((v) => v * DEG) as [number, number, number],
    halfTurnDeg: halfTurns.get(n.keyId) ?? 0,
  }])),
});

/** A thumb move with its six figures alone, the stamp left off. */
const bareMove = (m: ThumbSwitchDelta): ThumbSwitchDelta => ({ offsetX: m.offsetX, offsetY: m.offsetY, offsetZ: m.offsetZ, rotX: m.rotX, rotY: m.rotY, rotZ: m.rotZ });

/** A hand's thumb moves as the pose lays them, the stamps left off. */
function bareThumb(thumb: LykillThumbMoves): ThumbBoardAdjustments {
  const clusterBySide: ThumbBoardAdjustments['clusterBySide'] = {};
  for (const side of ['left', 'right'] as const) {
    const m = thumb.clusterBySide[side];
    if (m) clusterBySide[side] = bareMove(m);
  }
  return {
    switches: Object.fromEntries(Object.entries(thumb.switches).map(([id, m]) => [id, bareMove(m)])),
    clusterBySide,
    ...(thumb.clusterTiltDeg !== undefined ? { clusterTiltDeg: thumb.clusterTiltDeg } : {}),
  };
}

/** `state` posing `board` with `shapes` as its thumb shapes and `thumb` as its thumb moves alone (no user delta over them). */
function posingWith(state: KeyboardState, board: LykillBoard, shapes: LykillThumbShapes, thumb: ThumbBoardAdjustments): KeyboardState {
  return {
    ...state,
    useStandardPcb: false,
    boardThumbShapes: { ...state.boardThumbShapes, [board.id]: shapes },
    boardThumbMoves: { ...state.boardThumbMoves, [board.id]: thumb },
    thumbSwitchDeltas: { ...state.thumbSwitchDeltas, [board.id]: { switches: {}, clusterBySide: {} } },
  };
}

/** The thumb moves of a hand with the promote's in place of its shape keys' moves and its cluster moves. */
function thumbWith(base: ThumbBoardAdjustments, shapes: LykillThumbShapes, bySide: Partial<Record<'left' | 'right', { move: Move; switches: Record<string, Move> }>>): LykillThumbMoves {
  const shapeKeys = new Set(Object.values(shapes).flatMap((s) => s?.keys.map((k) => k.keyId) ?? []));
  const switches: LykillThumbMoves['switches'] = Object.fromEntries(Object.entries(base.switches).filter(([id]) => !shapeKeys.has(id)));
  const clusterBySide: LykillThumbMoves['clusterBySide'] = { ...base.clusterBySide };
  for (const side of ['left', 'right'] as const) {
    const done = bySide[side];
    if (!done) continue;
    for (const [id, m] of Object.entries(done.switches)) switches[id] = bareMove(m);
    clusterBySide[side] = bareMove(done.move);
  }
  return { switches, clusterBySide, ...(base.clusterTiltDeg !== undefined ? { clusterTiltDeg: base.clusterTiltDeg } : {}) };
}

/** The shapes as the core reads them, by side. */
const shapesBySide = (shapes: LykillThumbShapes): [('left' | 'right'), Shape][] =>
  (['left', 'right'] as const).flatMap((side) => (shapes[side] ? [[side, shapes[side] as unknown as Shape]] : []));

/** The check of the active hand: the pose with the promoted numbers against the pose before, every key. The refusal,
 * naming the place and the turn that are off (only those past the reading), or null. */
function checkPose(label: string, before: Dump, after: Dump): string | null {
  const read = dumpsApart(before, after, Object.keys(before.keys));
  if (read.missing.length > 0) return `under ${label}, the promoted pose does not give ${read.missing.join(', ')}`;
  if (withinReading(read)) return null;
  const off = [
    ...(read.mm > READ_MM + 1e-9 ? [`${read.mm.toFixed(1)} mm off at ${read.mmKey}`] : []),
    ...(read.deg > READ_DEG + 1e-9 ? [`${read.deg.toFixed(1)} degrees off at ${read.degKey}`] : []),
  ];
  return `under ${label}, the promoted cluster does not land where it stood: ${off.join(', ')}`;
}

/**
 * THE PROMOTE of `board` under `state` (the state as shown, at the active hand), or the refusal naming why it cannot
 * be written. See the file's head.
 */
export function promoteBoard(state: KeyboardState, board: LykillBoard, input: PromoteInput): Promoted | { refusal: string } {
  const label = board.name;
  const step = state.thumbRowStepMm;
  try {
    // The active hand: the board as shown (the key nodes the user sees, untented), then promoted.
    const halfTurns = halfTurnsOf(state, board);
    const activeBefore = dumpOf(board.id, welledNodesOf({ ...state, useStandardPcb: false }, board, false), halfTurns);
    const shapes: LykillThumbShapes = { ...input.shapes };
    const activeDone: Partial<Record<'left' | 'right', { move: Move; switches: Record<string, Move> }>> = {};
    for (const [side, shape] of shapesBySide(input.shapes)) {
      const hand = readHand(label, side, shape, input.activeThumb as unknown as Thumb, input.rowsBySide[side] ?? [], step, activeBefore);
      const done = promoteHand(label, hand, activeBefore);
      shapes[side] = done.shape as unknown as NonNullable<LykillThumbShapes[typeof side]>;
      activeDone[side] = { move: done.move, switches: done.switches };
    }
    const activeThumb = thumbWith(input.activeThumb, shapes, activeDone);
    const activeAfter = dumpOf(board.id, welledNodesOf(posingWith(state, board, shapes, bareThumb(activeThumb)), board, false), halfTurns);
    const activeRefusal = checkPose(`the ${input.activeId} hand`, activeBefore, activeAfter);
    if (activeRefusal) return { refusal: `${label} ${NOT_PROMOTED}: ${activeRefusal}; ${NOTHING_WRITTEN}.` };
    return { shapes, activeThumb };
  } catch (err) {
    return { refusal: `${label} ${NOT_PROMOTED}: ${err instanceof Error ? err.message : String(err)}; ${NOTHING_WRITTEN}.` };
  }
}
