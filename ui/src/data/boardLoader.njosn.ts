/**
 * A PCB board's outline and footprint plans from its njosn (`lykill-njosn.json`, `lykillNjosn.ts`): its file carries
 * neither. The loader sets `geometry.contours` from the njosn's edge and `geometry.footprintPlans` from its footprints
 * and pads, in memory: the drawn half as read, every other body its mirror. The marks the user made
 * (`LykillBoard.userMarks`) are footprints of their half too, each a plan from its members (`njosnMarks.ts`). No other
 * board has either.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillFootprintPlan } from '../types/lykillBoard';
import type { LykillNjosn } from '../types/lykillNjosn';
import { userMarkShapeOf } from './njosnMarks';
import { BoardValidationError } from './boardLoader.validation.fail';
import type { LykillSide } from '../types/lykillBoard.side';

type Outline = [number, number][];

/** The outline across the board's own middle: x negated, the order reversed so the winding stays. */
function mirrorOutline(outline: Outline): Outline {
  return outline.map(([x, y]): [number, number] => [x === 0 ? 0 : -x, y]).reverse();
}

/**
 * A board FILE holds no outline and no footprint plans: the loader sets `geometry.contours` and
 * `geometry.footprintPlans` from the njosn. Run on the file as read from disk, never on a board already loaded (its
 * outline is set).
 */
export function validateOutlinePlace(board: LykillBoard, source: string): void {
  if (board.geometry.contours !== undefined) {
    throw new BoardValidationError(board.id, source, 'geometry.contours', 'must not be in a board file: the outline is set at load from the njosn (assets.njosnPath)');
  }
  if (board.geometry.footprintPlans !== undefined) {
    throw new BoardValidationError(board.id, source, 'geometry.footprintPlans', 'must not be in a board file: the footprint plans are set at load from the njosn (assets.njosnPath)');
  }
}

/** The njosn is the one of board `sourceId`, and holds an outline. */
export function validateNjosn(njosn: LykillNjosn, sourceId: string, source: string): void {
  if (njosn.boardId !== sourceId) {
    throw new BoardValidationError(sourceId, source, 'boardId', `must be ${JSON.stringify(sourceId)}; got ${JSON.stringify(njosn.boardId)}`);
  }
  if (!Array.isArray(njosn.edge?.outline) || njosn.edge.outline.length < 3) {
    throw new BoardValidationError(sourceId, source, 'edge.outline', 'must hold the outline of the drawn half');
  }
}

/** The board with its outline set from the njosn: the drawn half as read, every other body of the board its mirror. */
export function withNjosnOutline(board: LykillBoard, njosn: LykillNjosn): LykillBoard {
  const contours: Partial<Record<LykillSide, Outline>> = {};
  for (const body of board.topology.bodies) {
    contours[body] = body === njosn.side ? njosn.edge.outline : mirrorOutline(njosn.edge.outline);
  }
  return { ...board, geometry: { ...board.geometry, contours } };
}

const negated = (n: number): number => (n === 0 ? 0 : -n);

/** A footprint's plan across the board's own middle: x negated, its axes' turn negated (the same lines mirrored), on
 * the other face. */
const mirrorFootprintPlan = ({ box: [x0, y0, x1, y1], rotationDeg, face, pin1 }: LykillFootprintPlan): LykillFootprintPlan => ({
  box: [negated(x1), y0, negated(x0), y1],
  rotationDeg: negated(rotationDeg),
  face: face === 'front' ? 'back' : 'front',
  ...(pin1 ? { pin1: [negated(pin1[0]), pin1[1]] } : {}),
});

/** The plans of the marks the user made on `body` (`mirrored`: the njosn's mirror), by mark id: the box of the
 * members' places, the turn of their pattern's long axis, the record's face, else the first member's footprint's (the
 * other on a mirrored body), the one member pad named "1", the members' places and the record's flip. A mark none of whose
 * members the njosn holds has none. */
function userMarkPlansOf(board: LykillBoard, njosn: LykillNjosn, body: LykillSide, mirrored: boolean): [string, LykillFootprintPlan][] {
  return (board.userMarks ?? []).flatMap((mark): [string, LykillFootprintPlan][] => {
    if (mark.side !== body) return [];
    const shape = userMarkShapeOf(njosn, mark, mirrored);
    if (!shape) return [];
    const drawn = mark.face ?? shape.face;
    const face = mirrored ? (drawn === 'front' ? 'back' : 'front') : drawn;
    return [[mark.id, {
      box: shape.box, rotationDeg: shape.axisDeg, face, ...(shape.pin1 ? { pin1: shape.pin1 } : {}),
      members: shape.points, ...(mark.flip ? { flip: true as const } : {}),
    }]];
  });
}

/** The board with its footprint plans set from the njosn, by footprint id: the drawn half's as read, every other
 * body's their mirror; and the plans of the marks the user made. */
export function withNjosnFootprintPlans(board: LykillBoard, njosn: LykillNjosn): LykillBoard {
  const read = njosn.footprints.map((fp): [string, LykillFootprintPlan] => {
    const ones = (njosn.pads[fp.id] ?? []).filter((pad) => pad.name === '1');
    const pin1: [number, number] | null = ones.length === 1 ? [ones[0].x, ones[0].y] : null;
    return [fp.id, { box: fp.box, rotationDeg: fp.rotationDeg, face: fp.face, ...(pin1 ? { pin1 } : {}) }];
  });
  const footprintPlans: Partial<Record<LykillSide, Record<string, LykillFootprintPlan>>> = {};
  for (const body of board.topology.bodies) {
    const mirrored = body !== njosn.side;
    footprintPlans[body] = Object.fromEntries([
      ...read.map(([id, plan]): [string, LykillFootprintPlan] => [id, mirrored ? mirrorFootprintPlan(plan) : plan]),
      ...userMarkPlansOf(board, njosn, body, mirrored),
    ]);
  }
  return { ...board, geometry: { ...board.geometry, footprintPlans } };
}

/**
 * Every part of a PCB board's list that names a footprint (`LykillPartRecord.footprint`) names one with a plan on every
 * half the part goes to: a footprint of the njosn or a mark the user made (`withNjosnFootprintPlans`). Run on a board
 * with its plans set.
 */
export function validatePartFootprints(board: LykillBoard, source: string): void {
  (board.parts ?? []).forEach((part, i) => {
    if (part.footprint === undefined) return;
    const bodies = part.halves === 'both' ? board.topology.bodies : [part.halves];
    for (const body of bodies) {
      if (!board.geometry.footprintPlans?.[body]?.[part.footprint]) {
        throw new BoardValidationError(board.id, source, `parts[${i}].footprint`, `names ${part.footprint}, which the ${body} half has no footprint or mark for`);
      }
    }
  });
}
