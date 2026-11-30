/**
 * partPicker.addSpacing -- ADD NEVER STACKS. A part the picker's Add has just put on the list lands where its engine lands
 * it (its kind's landing point). Once that build has answered, the landing is tested against the half as it stands: the
 * copy's keep-out body (its mount's declared one, as the collisions bar reads it) against the bodies of the half's placed
 * parts and the keys' keep-out boxes, by the bar's own pair check (`evaluatePairwiseBodyCollisions`) on the key poses the
 * viewport shows. Where the bar would name the copy there, the places beside it are tested the same way (`partStepSeat`,
 * `mountToWall.standing.ts`: its own width plus a small gap, right, then left, then further out each side), and the
 * first that clears is written ONCE as the part's seat (`setPartSeat`), for the halves Add put the part on; a part set in
 * the faceplate that takes no place beside its landing is written at its landing, riding the key nearest it (the one
 * time its key is chosen by closeness). Nothing is written or built per place. Where none clears, the part stays at its landing point and the
 * bar names it: a part is never refused. The bar stays the last word
 * on the build that follows.
 *
 * THE CLEAR-SEAT WALK is the ghost move's too (`SelectionGizmo.ghostDrop.ts`): a part dropped on a seat is tested there
 * and stepped aside from it the same way (`clearSeatOf`), and a part dropped on the other half is settled once that
 * half's engine has built it (`whenPartBuilt`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { standsOnSurface } from '@/data/wallPartKinds';
import type { LykillPartSeat } from '@/types/lykillBoard';
import type { SelectedPart, PartHalves } from '@/types/keyboardTypes.partSeat';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { partHandOf, shownSeatEngine } from '@/stores/keyboardStore/keyboardStore.partSeat';
import type { KeyBodyObb } from '../boardWellPose/boardWellPose.bodies';
import { faceplateBodiesOf } from '../KeyboardCanvas/KeyboardCanvas.faceplateBodies';
import { isSculptedEngineHalf } from '../sculpted/sculptedShell/sculptedShell.halfEngine';
import { evaluatePairwiseBodyCollisions } from '../validation/pairwiseBodySolver';
import { partBodiesOf, seatBoxOf } from '../mountToWall/mountToWall.box';
import {
  faceplateStanding, partOptionNow, partStepBase, partStepSeat, partWallsNow, standingPose, partCategoryOf,
} from '../mountToWall/mountToWall.standing';
import { readShownKeyPoses } from '../SelectionGizmo/SelectionGizmo.shownKeys';

/** How many places Add tries beside the landing: three each side. */
const MAX_STEPS = 6;

/** `reports` without the entry `id`. */
function withoutId<T>(reports: Readonly<Record<string, T>>, id: string): Record<string, T> {
  return Object.fromEntries(Object.entries(reports).filter(([key]) => key !== id));
}

/** The keep-out bodies of the half's parts other than `part`, as the bar reads them, and the body `part` would have at
 * `seat` (`null`: at its landing point); `null` when it has none there. */
function bodiesAt(part: SelectedPart, seat: LykillPartSeat | null): { others: KeyBodyObb[]; own: KeyBodyObb } | null {
  const geometry = useGeometryStore.getState();
  const right = part.side === 'right';
  const k = useKeyboardStore.getState();
  const parts = k.parts;
  const instance = parts.find((p) => p.id === part.id);
  const board = useBoardStore.getState().activeBoard;
  const body = board?.topology.bodies.includes(part.side) ? part.side : 'center';
  const walls = right ? geometry.wallMountsRight : geometry.wallMountsLeft;
  const plates = right ? geometry.faceplatePartsRight : geometry.faceplatePartsLeft;
  if (!instance) return null;
  const others = [...partBodiesOf(withoutId(walls, part.id), parts, body, shownSeatEngine(k)), ...faceplateBodiesOf(withoutId(plates, part.id), parts, body)];
  if (partCategoryOf(k, part) === 'faceplate') {
    const report = plates[part.id];
    // A seat asked is read on the half's anchor, as the part's node reads it.
    const at = report && seat && !('wall' in seat) ? { ...report, ...faceplateStanding(seat, report) } : report;
    const own = at ? faceplateBodiesOf({ [part.id]: at }, [instance], body)[0] : undefined;
    return own ? { others, own } : null;
  }
  const built = walls[part.id];
  const option = partOptionNow(k, part.id);
  const box = option ? seatBoxOf(option) : null;
  if (!built || !option || !box || 'missing' in box) return null;
  const pose = seat ? standingPose(seat, built, partWallsNow(part.side), box, partHandOf(board?.topology.bodies, part.side), option.mount?.wallFace ?? null) : built.seat;
  const own = pose ? partBodiesOf({ [part.id]: { ...built, seat: pose } }, [instance], body, shownSeatEngine(k))[0] : undefined;
  return own ? { others, own } : null;
}

/** Whether the bar's pair check names `part` standing at `seat` (`null`: its landing) against the keys the viewport shows
 * and the half's other parts; `null` where that cannot be read (no viewport, no body). */
function barNames(part: SelectedPart, seat: LykillPartSeat | null): boolean | null {
  const shown = readShownKeyPoses();
  const bodies = bodiesAt(part, seat);
  if (!shown || !bodies) return null;
  const k = useKeyboardStore.getState();
  const capDatumLiftMm = k.useStandardPcb && !isSculptedEngineHalf(part.side) ? switchGeometrySpecOf(k.switchType).glbModelOriginOffsetZMm : 0;
  const report = evaluatePairwiseBodyCollisions(part.side === 'right' ? shown.rightNodes : shown.leftNodes, part.side, capDatumLiftMm, {
    switchType: k.switchType, keycapProfile: k.defaultKeycapProfile, socketVariant: k.socketVariant,
    columnSpacing: k.columnSpacing, rowSpacing: k.rowSpacing,
    partBodies: { [part.side]: [...bodies.others, bodies.own] },
  });
  return report.collisions.some((c) => c.labelA === bodies.own.name || c.labelB === bodies.own.name);
}

/** The first place beside `base` that the bar would not name, where it names `part` standing at `at` (`null`: as its
 * engine built it); else `null` (it stands: it is clear, or none is, or it cannot be read). A part that stands on its
 * surface (`standsOnSurface`, a battery holder) is never stepped aside: it lands at the half's centre and stands where it
 * is put, its strikes the bar's cautions. */
function freeSeatFrom(part: SelectedPart, base: LykillPartSeat, at: LykillPartSeat | null): LykillPartSeat | null {
  const instance = useKeyboardStore.getState().parts.find((p) => p.id === part.id);
  if ((instance && standsOnSurface(instance)) || barNames(part, at) !== true) return null;
  for (let n = 1; n <= MAX_STEPS; n++) {
    const seat = partStepSeat(useKeyboardStore.getState(), part, base, n);
    if (seat && barNames(part, seat) === false) return seat;
  }
  return null;
}

/** The first place beside `part`'s landing that the bar would not name, else `null`. */
function freeSeatOf(part: SelectedPart): LykillPartSeat | null {
  const base = partStepBase(useKeyboardStore.getState(), part);
  return base ? freeSeatFrom(part, base, null) : null;
}

/** THE CLEAR SEAT of `part` asked to stand at `seat` (its half's frame): `seat` where the bar would not name it there,
 * else the first place beside it that clears, else `seat` itself (the bar names it: a part is never refused). */
export function clearSeatOf(part: SelectedPart, seat: LykillPartSeat): LykillPartSeat {
  return freeSeatFrom(part, seat, seat) ?? seat;
}

/** Whether the engine has built `part` at its landing (no seat asked yet): `true`; `false` before it has; `null` where
 * it is built on a seat, or is no part of a wall or the faceplate. */
function landedNow(part: SelectedPart): boolean | null {
  const category = partCategoryOf(useKeyboardStore.getState(), part);
  if (category === 'pcb') return null;
  const geometry = useGeometryStore.getState();
  const right = part.side === 'right';
  if (category === 'faceplate') {
    const report = (right ? geometry.faceplatePartsRight : geometry.faceplatePartsLeft)[part.id];
    return report ? (report.landed ? true : null) : false;
  }
  const report = (right ? geometry.wallMountsRight : geometry.wallMountsLeft)[part.id];
  return report ? (report.asked === null ? true : null) : false;
}

/** Whether `part`'s half engine has built it: `true`; `false` before it has; `null` for a part on a PCB (its engine
 * publishes no report of it). */
function builtNow(part: SelectedPart): boolean | null {
  const category = partCategoryOf(useKeyboardStore.getState(), part);
  if (category === 'pcb' || category === 'bay') return null;
  const geometry = useGeometryStore.getState();
  const right = part.side === 'right';
  const reports = category === 'faceplate'
    ? (right ? geometry.faceplatePartsRight : geometry.faceplatePartsLeft)
    : (right ? geometry.wallMountsRight : geometry.wallMountsLeft);
  return part.id in reports;
}

/** Runs `then` once `ready` answers `true` (read now and on every geometry publish); `null` ends the wait without it,
 * as does `part` leaving the list. */
function onceReady(part: SelectedPart, ready: () => boolean | null, then: () => void): void {
  let unsubscribe: () => void = () => undefined;
  const settle = (): void => {
    const listed = useKeyboardStore.getState().parts.some((p) => p.id === part.id);
    const answer = listed ? ready() : null;
    if (answer === false) return;
    unsubscribe();
    if (answer) then();
  };
  unsubscribe = useGeometryStore.subscribe(settle);
  settle();
}

/** Runs `then` once `part`'s half engine has built it on its half (at once if it has); never for a part on a PCB, or
 * one that leaves the list first. */
export function whenPartBuilt(part: SelectedPart, then: () => void): void {
  onceReady(part, () => builtNow(part), then);
}

/**
 * Spaces the part `part`, just added with no seat on `halves` (the halves Add put it on), from the parts beside it (see
 * the header). `part` is the half the spacing is read on (the left for Both). Returns at once; when the half's engine has
 * built the part at its landing, the one write is made (if any), on `halves` whatever the edit scope is by then (Both:
 * the one seat both halves read, the right's mirrored; Left or Right: that half alone), and the work ends. It also ends
 * if the part leaves the list or is seated by someone else first.
 */
export function spaceAddedPart(part: SelectedPart, halves: PartHalves): void {
  onceReady(part, () => landedNow(part), () => {
    // A part set in the faceplate is written at its landing where it takes no place beside it: its key is chosen once, here.
    const seat = freeSeatOf(part) ?? (partCategoryOf(useKeyboardStore.getState(), part) === 'faceplate' ? partStepBase(useKeyboardStore.getState(), part) : null);
    if (seat) useKeyboardStore.getState().setPartSeat(part, seat, halves);
  });
}
