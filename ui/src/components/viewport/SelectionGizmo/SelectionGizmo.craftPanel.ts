/**
 * SelectionGizmo.craftPanel.ts -- the gizmo's PANEL'S PLANE target: a craft's selection set (`craftGroupIdsOf`), moved on
 * the panel it stands in, as a keyboard's selection moves. The panel's frame as the craft scene draws it
 * (`craftBox.frames.ts`, in the net or assembled) is the plane. The anchor stands on the set's centre (one part: its
 * own centre), as a keyboard's gizmo stands on its group's centre, and its handles lie along the Nudge Frame as the
 * keyboard's one frame definition gives it for the set's anchor part (`frameQuaternionOf` of `craftMemberFrameOf`):
 * Panel the panel's x and y, Part turned by the anchor part's yaw; the turn handle about the panel's normal. A drag is
 * the anchor's real move on the plane from where it began, written through the set's one writer the steppers share
 * (`withCraftSetMoved`): the same shift for every part, the turn about the set's centre (Group) or each part's own (Solo)
 * by the keyboard's pivot, each part's x, y and yaw into the craft file, the drag one undo step of the craft's history.
 * A part seated in a corner has its x and yaw from its corner and writes its y alone (`craftPanel.corner.ts`): it slides
 * up and down its corner, its gizmo the y handle on the panel's axes and no turn (`craftGizmoAxesOf`).
 *
 * A CUTTER'S HOLE on a panel (`craftHolePlaneTargetOf`) takes the plane seam's target (`HolePlaneTarget`, the
 * `FootGizmo`'s, as a keyboard hole's does) with the panel's frame as drawn as its frame: the dot on the panel's outer
 * face (z 0), the two move handles along the panel's x and y, no turn.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { craftSetCentreOf, normalisedYaw, round2, type CraftPartPlace } from '@/components/studio/craft/craftPartEdits';
import {
  craftMemberFrameOf, craftNudgeFrameOf, withCraftSetMoved, type CraftGroupMember,
} from '@/components/studio/craft/craftPlacing';
import { useCraftStore } from '@/stores/craftStore';
import { frameQuaternionOf } from '@/stores/keyboardStore/selectionActions/selectionActions.frames';
import type { SmidBoxFace, SmidCutterHole } from '@/types/lykillSmid';
import type { TransformTool } from '@/types/keyboardTypes';
import type { NudgeFrame, SelectionPivot } from '@/types/keyboardTypes.selectionSet';
import type { HolePlaneTarget } from './SelectionGizmo.hole';

/** The anchor part of the set and the plane the set moves in. */
export interface CraftPanelTarget {
  face: SmidBoxFace;
  partId: string;
  /** The panel's plane in the world as the scene draws it: x right and y up on the panel, z its outward normal, the
   * origin at the centre of its outer face. */
  frame: THREE.Matrix4;
  /** Where the anchor part is drawn on the panel's plane. */
  place: CraftPartPlace;
  /** The part is seated in a corner: it slides along the panel's y alone. */
  isCornered: boolean;
}

/**
 * The anchor's pose in the world for the selection set `set` on `target`'s panel (`set` the parts of that panel, the
 * anchor part among them): on the set's centre, its axes the Nudge Frame `nudgeFrame`'s for the anchor part. With no
 * set held (the file not loaded), the anchor part on the panel's axes.
 */
export function craftAnchorOf(
  target: CraftPanelTarget, set: readonly CraftGroupMember[], nudgeFrame: NudgeFrame,
): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const panel = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(target.frame));
  const anchor = set.find((m) => m.part.id === target.partId);
  const at = set.length > 0 ? craftSetCentreOf(set.map((m) => m.place)) : target.place;
  const position = new THREE.Vector3(at.x, at.y, 0).applyMatrix4(target.frame);
  if (anchor === undefined) return { position, quaternion: panel };
  const member = craftMemberFrameOf(anchor, [panel.x, panel.y, panel.z, panel.w]);
  return { position, quaternion: frameQuaternionOf(member, craftNudgeFrameOf(nudgeFrame)) };
}

/** Where the anchor's world matrix `anchor` stands on the plane `frame`: its point, and the turn of its x axis from the
 * panel's x about the normal, degrees counter-clockwise. */
export interface CraftPlaneRead {
  x: number;
  y: number;
  angleDeg: number;
}

/** `anchor` read on the plane `frame` (`CraftPlaneRead`). */
export function craftPlaneReadOf(frame: THREE.Matrix4, anchor: THREE.Matrix4): CraftPlaneRead {
  const local = new THREE.Matrix4().copy(frame).invert().multiply(anchor);
  const e = local.elements;
  return { x: e[12], y: e[13], angleDeg: THREE.MathUtils.radToDeg(Math.atan2(e[1], e[0])) };
}

/** Where a drag began: the plane, the anchor read on it, every part of the set where it stood then (the anchor part
 * first), and the pivot it turns by. The drag writes these parts whatever re-renders meanwhile. */
export interface CraftDragStart {
  frame: THREE.Matrix4;
  from: CraftPlaneRead;
  set: readonly CraftGroupMember[];
  pivot: SelectionPivot;
}

/** The start of a drag on the plane `frame` with the anchor at world matrix `anchor`: the set `set` as it stands now
 * and the keyboard's pivot `pivot`. */
export function craftDragStartOf(
  frame: THREE.Matrix4, anchor: THREE.Matrix4, set: readonly CraftGroupMember[], pivot: SelectionPivot,
): CraftDragStart {
  return { frame: frame.clone(), from: craftPlaneReadOf(frame, anchor), set, pivot };
}

/** Writes the set of the drag `start` carried by the anchor's move to world matrix `anchor`: every part shifted by the
 * anchor's shift on the plane and turned by its turn about the normal, about the set's centre or each its own
 * (`withCraftSetMoved`). */
export function applyCraftSetDrag(start: CraftDragStart, anchor: THREE.Matrix4): void {
  const now = craftPlaneReadOf(start.frame, anchor);
  const shift = { x: round2(now.x - start.from.x), y: round2(now.y - start.from.y) };
  const turnDeg = normalisedYaw(now.angleDeg - start.from.angleDeg);
  useCraftStore.getState().editOpenFile((file) => withCraftSetMoved(file, start.set, () => shift, turnDeg, start.pivot));
}

/** The handles the gizmo shows for `target` under `tool`: a part seated in a corner the y handle alone and no turn, any
 * other set the plane's two and the turn about its normal. */
export function craftGizmoAxesOf(target: CraftPanelTarget, tool: Exclude<TransformTool, 'select'>): { x: boolean; y: boolean; z: boolean } {
  if (tool === 'rotate') return { x: false, y: false, z: !target.isCornered };
  return { x: !target.isCornered, y: true, z: false };
}

/** The plane target of hole `hole` on the panel drawn at `frame` (see the header). */
export function craftHolePlaneTargetOf(hole: Pick<SmidCutterHole, 'x' | 'y'>, frame: THREE.Matrix4): HolePlaneTarget {
  return {
    target: { frame, at: { x: hole.x, y: hole.y }, z: 0 },
    placeOf: (at) => ({ x: round2(at.x), y: round2(at.y) }),
    centre: new THREE.Vector3(hole.x, hole.y, 0),
  };
}
