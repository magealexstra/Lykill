/**
 * SelectionGizmo.ghostDrop.ts -- THE GHOST MOVE'S DROP: the one settle write of the selection let go at the drop point,
 * one undo step.
 *
 * THE MOVE: the set moves rigidly by the drop's offset through the drag's own writer (`applySelectionGizmoDrag`,
 * `applySelectionGizmoGroupDrag`), as one frame of a drag writes it, with no stop at contact: each key's adjustment as a
 * move writes it, on the plane the drag ran on (the board's, or the well's key plane), and a part through its constraint.
 *
 * THEN EACH PART BY ITS CATEGORY, from the drop point:
 * - ON A WALL: its seat at the drop, read against the wall nearest it (`partSeatToStore`), then snapped to that wall,
 *   facing out, at the drop's height (`partSnapSeat`, Snap to Surface's seat). A part no wall holds keeps the seat it was
 *   dropped at and is named in the collisions bar, as the Snap to Surface act names it (`recordSnapRefusals`).
 * - IN THE FACEPLATE: on the plate where its constraint sets it (the writer's own move), on the half's anchor, where it
 *   stands (a part reads no key for its place).
 * - ON A PCB: in plan where its constraint sets it; on its bay: not moved.
 * Then the clear-seat walk the picker's Add makes (`clearSeatOf`): where the collisions bar would name the part, the
 * first place beside it that clears; where none does, it stands at the drop point and the bar names the pair.
 *
 * OVER THE OTHER HALF: a part on a wall or the PCB standing on one half whose drop point is nearer the other half's
 * keys than its own is re-homed there (`partRehomed`): its halves become that half and its seat that half's own, the
 * dropped pose carried into that half's frame; the selection follows it. A faceplate part never changes half: its seat
 * is read on its own half's faceplate, and a drag never carries it across. That half's engine builds it there, and then the wall snap and the
 * clear-seat walk settle it (`whenPartBuilt`). A part on both halves stands on the other half already and settles on its
 * own; a key is written on its own half.
 *
 * A part the picker has just added (the store's `ghostPart`) is placed by the drop and stands ghosted no more.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { partRehomed } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { recordSnapRefusals, snapRefusalOf, type RefusedSnapPart } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import type { PartHalves, SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { SelectionMember } from '@/types/keyboardTypes.selectionSet';
import type { PartSeatsByBoard } from '../mountToWall/mountToWall.standing';
import {
  currentPartSeat, faceplatePartNow, partBuiltNow, partCategoryOf, partLevelNow, partScenePointOf, partSeatToStore,
  partSnapSeat, pcbPartSeatNow, type PartCategory,
} from '../mountToWall/mountToWall.standing';
import { seatTurnOf, tiltFields } from '../mountToWall/mountToWall.seat';
import { clearSeatOf, whenPartBuilt } from '../PartPickerModal/partPicker.addSpacing';
import {
  applySelectionGizmoDrag, applySelectionGizmoGroupDrag, type SelectionGizmoDragStart,
} from './SelectionGizmo.drag';
import { type SelectionGizmoGroup } from './SelectionGizmo.group';
import type { SelectionGizmoDelta } from './SelectionGizmo.stop';
import { readShownKeyPoses } from './SelectionGizmo.shownKeys';

type Half = 'left' | 'right';

/** What a drop settles: the drag's start, its offset in the anchor half's frame, the set, and the parts among it. */
export interface GhostDrop {
  start: SelectionGizmoDragStart;
  delta: SelectionGizmoDelta;
  group: SelectionGizmoGroup | null;
  anchor: SelectionMember;
  anchorHalf: Half;
  parts: readonly SelectedPart[];
}

/** `side`'s half placed in the scene as the canvas shows it; the identity while no canvas is mounted. */
function halfMatrixOf(side: Half): THREE.Matrix4 {
  const shown = readShownKeyPoses();
  if (!shown) return new THREE.Matrix4();
  const t = side === 'right' ? shown.rightTransform : shown.leftTransform;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...t.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...t.rotation, 'XYZ')),
    new THREE.Vector3(...t.scale),
  );
}

/** `side`'s half turn in the scene. */
const halfTurnOf = (side: Half): THREE.Quaternion => {
  const q = new THREE.Quaternion();
  halfMatrixOf(side).decompose(new THREE.Vector3(), q, new THREE.Vector3());
  return q;
};

/** The half whose shown keys stand nearest the scene point `at` in plan; `null` on a board with one body. */
function halfUnder(at: THREE.Vector3): Half | null {
  const bodies = useBoardStore.getState().activeBoard?.topology.bodies ?? [];
  const shown = readShownKeyPoses();
  if (!shown || !bodies.includes('left') || !bodies.includes('right')) return null;
  let best: { half: Half; mm: number } | null = null;
  for (const half of ['left', 'right'] as const) {
    const m = halfMatrixOf(half);
    for (const node of half === 'right' ? shown.rightNodes : shown.leftNodes) {
      const p = new THREE.Vector3(...node.position).applyMatrix4(m);
      const mm = Math.hypot(p.x - at.x, p.y - at.y);
      if (!best || mm < best.mm) best = { half, mm };
    }
  }
  return best?.half ?? null;
}

/** `part`'s seat as a pose in its half's frame, as `seats` hold it, and the floor datum its `z` stands over. */
function poseOf(part: SelectedPart, category: PartCategory, seats: PartSeatsByBoard): { pose: LykillPartPlanSeat; datumZ: number } | null {
  const k = useKeyboardStore.getState();
  if (category === 'wall') {
    const pose = currentPartSeat(k, part, seats);
    return pose ? { pose, datumZ: partBuiltNow(part)?.datumZ ?? 0 } : null;
  }
  const pose = category === 'faceplate' ? faceplatePartNow(k, part, seats)?.seat : pcbPartSeatNow(k, part, seats)?.seat;
  return pose ? { pose, datumZ: 0 } : null;
}

/** A pose carried by `shift` (its half's frame). */
const shifted = (pose: LykillPartPlanSeat, shift: THREE.Vector3): LykillPartPlanSeat =>
  ({ ...pose, x: pose.x + shift.x, y: pose.y + shift.y, z: pose.z + shift.z });

/** A part settled where it stands now by its category (see the header), written for `halves`: a wall part snapped to
 * the wall it is read against and stepped clear, a faceplate part stepped clear where it stands. A wall part no wall
 * holds keeps its dropped seat, and `settle` returns the refusal the bar names for it (`snapRefusalOf`). */
function settle(part: SelectedPart, halves: PartHalves): RefusedSnapPart | null {
  const store = useKeyboardStore.getState();
  const category = partCategoryOf(store, part);
  const now = category === 'faceplate' ? faceplatePartNow(store, part)?.seat ?? null : null;
  const seat = category === 'wall' ? partSnapSeat(store, part) : now;
  if (!seat) return category === 'wall' ? snapRefusalOf(store, part) : null;
  const clear = clearSeatOf(part, seat);
  if (category === 'wall' || clear !== now) store.setPartSeat(part, clear, halves);
  return null;
}

/** Records what the drop's snaps left where they stand on the refused-act record (the Snap to Surface act's own, one
 * `act_refused` line a part in the bar); with none left, a standing snap refusal clears. */
const recordSettleRefusals = (refused: readonly RefusedSnapPart[]): void =>
  recordSnapRefusals(useKeyboardStore.getState(), refused);

/** The store's ghost flag cleared if `parts` holds the part the picker has just added: a part placed by a move stands
 * ghosted no more. */
export function placeGhostPart(parts: readonly SelectedPart[]): void {
  const ghostId = useKeyboardStore.getState().ghostPart?.id;
  if (ghostId !== undefined && parts.some((p) => p.id === ghostId)) useKeyboardStore.setState({ ghostPart: null });
}

/** `part` re-homed on the half `to` at its pose carried there from its own half (see the header); the member it is now. */
function rehome(part: SelectedPart, category: PartCategory, to: Half, shift: THREE.Vector3, seats: PartSeatsByBoard): SelectedPart | null {
  const from = poseOf(part, category, seats);
  if (!from) return null;
  const pose = shifted(from.pose, shift);
  const there = new THREE.Vector3(pose.x, pose.y, from.datumZ + pose.z)
    .applyMatrix4(halfMatrixOf(part.side)).applyMatrix4(halfMatrixOf(to).invert());
  const turn = halfTurnOf(to).invert().multiply(halfTurnOf(part.side)).multiply(seatTurnOf(pose));
  const e = new THREE.Euler().setFromQuaternion(turn, 'ZXY');
  const deg = THREE.MathUtils.radToDeg;
  const seat: LykillPartPlanSeat = category === 'pcb'
    ? { x: there.x, y: there.y, z: 0, yawDeg: deg(e.z) }
    : { x: there.x, y: there.y, z: there.z - from.datumZ, yawDeg: deg(e.z), ...tiltFields(deg(e.x), deg(e.y)) };
  const store = useKeyboardStore.getState();
  store.updateParams(partRehomed(store, part.id, to, seat));
  const moved = { id: part.id, side: to };
  useKeyboardStore.setState((s) => ({
    selectedMembers: s.selectedMembers.map((m) => (typeof m !== 'string' && m.id === part.id && m.side === part.side ? moved : m)),
  }));
  return moved;
}

/**
 * Settles the ghost move's drop (see the header) in one undo step. A part re-homed on the other half settles there once
 * that half's engine has built it, a step of its own.
 */
export function settleGhostDrop(drop: GhostDrop): void {
  const { start, delta, group, anchor, anchorHalf, parts } = drop;
  // The drop's offset in the scene, and each part's seat point there before the move.
  const offset = new THREE.Vector3(delta.dx, delta.dy, delta.dz).applyQuaternion(halfTurnOf(anchorHalf));
  const before = parts.map((part) => ({ part, at: partScenePointOf(useKeyboardStore.getState(), part) }));
  // A part the picker has just added is placed by the drop: it stands ghosted no more.
  placeGhostPart(parts);
  const store = useKeyboardStore.getState();
  store.startTransaction();
  if (group) applySelectionGizmoGroupDrag(start, delta, group);
  else applySelectionGizmoDrag(start, delta, anchor);
  const rehomed: SelectedPart[] = [];
  const refused: RefusedSnapPart[] = [];
  for (const { part, at } of before) {
    const category = partCategoryOf(useKeyboardStore.getState(), part);
    if (category === 'bay') continue;
    const shift = offset.clone().applyQuaternion(halfTurnOf(part.side).invert());
    const to = at ? halfUnder(at.clone().add(offset)) : null;
    const onOneHalf = useKeyboardStore.getState().parts.find((p) => p.id === part.id)?.halves !== 'both';
    if (to && to !== part.side && onOneHalf && category !== 'faceplate') {
      const moved = rehome(part, category, to, shift, start.partSeatsByBoard);
      if (moved) rehomed.push(moved);
      continue;
    }
    if (category === 'wall') {
      const from = poseOf(part, category, start.partSeatsByBoard);
      if (!from) continue;
      const k = useKeyboardStore.getState();
      k.setPartSeat(part, partSeatToStore(k, part, shifted(from.pose, shift), null, partLevelNow(k, part, start.partSeatsByBoard)), k.activeBorderSide);
    }
    const left = settle(part, useKeyboardStore.getState().activeBorderSide);
    if (left) refused.push(left);
  }
  useKeyboardStore.getState().commitTransaction();
  recordSettleRefusals(refused);
  for (const part of rehomed) {
    whenPartBuilt(part, () => {
      const left = settle(part, part.side);
      if (left) recordSettleRefusals([left]);
    });
  }
}
