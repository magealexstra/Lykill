/**
 * SelectionGizmo.shownKeys -- the shown key layout, where every group turn and every member's frames read the keys
 * from. The store holds no key poses, so the canvas publishes the shown key nodes and half transforms here
 * (`usePublishShownKeyPoses`, in `KeyboardCanvas`), in the 3D and the 2D view alike; the readers outside the canvas
 * take them back (`readShownKeyPoses`), a key's frames (`shownKeyFramesOf`, `shownSelectionKeyFrames`), and the members'
 * poses about their centre (`shownGroupPosesOf`; the Q / E rotate steps and the nudge card's rotation buttons hand
 * `shownSelectionGroupPoses` to the store's `rotateSelection`). It reads no store.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect } from 'react';
import * as THREE from 'three';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { KeyNode } from '@/types/keyboardTypes';
import type { HalfTransform } from '../assemblyViewerTransforms';
import type {
  SelectionGroupPose, SelectionGroupPoses, SelectionMemberFrame, SelectionMemberFrames,
} from '@/types/keyboardTypes.selectionSet';

export type Half = 'left' | 'right';

export type Vec3 = [number, number, number];

/** A part's seat point in its half's frame, the pivot it turns about; null where the part has no seat yet. */
export type ShownPartPivot = (part: SelectedPart) => Vec3 | null;

/** The shown key layout: each half's key nodes (half frame) and the half's transform into the scene. */
export interface ShownKeyPoses {
  leftNodes: KeyNode[];
  rightNodes: KeyNode[];
  leftTransform: HalfTransform;
  rightTransform: HalfTransform;
}

/** A half's transform into the scene as a matrix. */
export const halfMatrixOf = (t: HalfTransform) => new THREE.Matrix4().compose(
  new THREE.Vector3(...t.position),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...t.rotation, 'XYZ')),
  new THREE.Vector3(...t.scale),
);

/** One shown member before it is carried into the anchor's frame: its id, its half, where it stands in that half. */
interface ShownEntry {
  id: string;
  half: Half;
  position: Vec3;
}

/**
 * Where the drawn keys of `keyIds` and the seated `parts` stand in one move frame, and their centre; null when none is
 * placed. The anchor is `anchorId` when it is placed, else the first placed member; the move is read in the anchor's
 * half frame. Each member's position is carried into that frame (`M_anchor^-1 * M_half`) and `toHalf` is the rotation
 * back into its own half (`R_half^-1 * R_anchor`), so a group across both halves moves as one rigid body in the scene.
 * The centre is the mean of the positions.
 */
export function shownGroupPosesOf(
  keyIds: readonly string[], parts: readonly SelectedPart[], anchorId: string | null, shown: ShownKeyPoses,
  pivotOf?: ShownPartPivot,
): { poses: SelectionGroupPose[]; centre: Vec3; anchorId: string; anchorHalf: Half } | null {
  const keys = keyIds.flatMap((keyId): ShownEntry[] => {
    const left = shown.leftNodes.find((n) => n.keyId === keyId);
    const node = left ?? shown.rightNodes.find((n) => n.keyId === keyId);
    return node ? [{ id: keyId, half: left ? 'left' : 'right', position: node.position }] : [];
  });
  const seated = parts.flatMap((part): ShownEntry[] => {
    const position = pivotOf?.(part);
    return position ? [{ id: part.id, half: part.side, position }] : [];
  });
  const found = [...keys, ...seated];
  if (found.length === 0) return null;
  const anchorEntry = found.find((f) => f.id === anchorId) ?? found[0];
  const matrices = { left: halfMatrixOf(shown.leftTransform), right: halfMatrixOf(shown.rightTransform) };
  const quats = {
    left: new THREE.Quaternion().setFromEuler(new THREE.Euler(...shown.leftTransform.rotation, 'XYZ')),
    right: new THREE.Quaternion().setFromEuler(new THREE.Euler(...shown.rightTransform.rotation, 'XYZ')),
  };
  const intoAnchor = matrices[anchorEntry.half].clone().invert();
  const poses = found.map(({ id, half, position }): SelectionGroupPose => {
    const p = new THREE.Vector3(...position).applyMatrix4(matrices[half]).applyMatrix4(intoAnchor);
    const q = quats[half].clone().invert().multiply(quats[anchorEntry.half]);
    return { keyId: id, position: [p.x, p.y, p.z], toHalf: [q.x, q.y, q.z, q.w] };
  });
  const centre = [0, 1, 2].map(
    (i) => poses.reduce((sum, p) => sum + p.position[i], 0) / poses.length,
  ) as Vec3;
  return { poses, centre, anchorId: anchorEntry.id, anchorHalf: anchorEntry.half };
}

/** The shown key layout the canvas last published; null while no canvas is mounted. */
let shownKeyPoses: ShownKeyPoses | null = null;

/** The shown key layout set (the canvas's, `usePublishShownKeyPoses`; the headless check's, `plate:check --hold`). */
export const publishShownKeyPoses = (next: ShownKeyPoses | null): void => {
  shownKeyPoses = next;
};

/** The canvas publishes its shown key layout here, for the turns made outside the gizmo (`shownSelectionGroupPoses`). */
export function usePublishShownKeyPoses(
  leftNodes: KeyNode[], rightNodes: KeyNode[], leftTransform: HalfTransform, rightTransform: HalfTransform,
): void {
  useEffect(() => {
    const published: ShownKeyPoses = { leftNodes, rightNodes, leftTransform, rightTransform };
    publishShownKeyPoses(published);
    return () => {
      if (shownKeyPoses === published) publishShownKeyPoses(null);
    };
  }, [leftNodes, rightNodes, leftTransform, rightTransform]);
}

/**
 * Each drawn key of `keyIds` as the three frames read it (`frameQuaternionOf`): its rotation as shown in its half, the
 * half's rotation, and the turn about board Y the pose gave it: an upright key's own (`KeyNode.poseTurnAboutYRad`, the
 * counter-turn), else the Ergonomics tent it carries (`KeyNode.handTent`). A key not drawn is left out. The gizmo, the
 * compass, the steppers and the hotkeys all read a key's frames from here.
 */
export function shownKeyFramesOf(keyIds: readonly string[], shown: ShownKeyPoses): SelectionMemberFrame[] {
  const halves = [
    { nodes: shown.leftNodes, t: shown.leftTransform, side: 'left' as const },
    { nodes: shown.rightNodes, t: shown.rightTransform, side: 'right' as const },
  ];
  return keyIds.flatMap((keyId): SelectionMemberFrame[] => {
    const half = halves.find((h) => h.nodes.some((n) => n.keyId === keyId));
    const node = half?.nodes.find((n) => n.keyId === keyId);
    if (!half || !node) return [];
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...node.rotation, 'XYZ'));
    const h = new THREE.Quaternion().setFromEuler(new THREE.Euler(...half.t.rotation, 'XYZ'));
    const turn = node.poseTurnAboutYRad !== undefined
      ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), node.poseTurnAboutYRad)
      : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), node.handTent?.aboutXRad ?? 0)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), node.handTent?.aboutYRad ?? 0));
    return [{
      id: keyId, kind: node.isThumb ? 'thumb' : 'key', side: half.side, rotation: [q.x, q.y, q.z, q.w], half: [h.x, h.y, h.z, h.w], poseTurn: [turn.x, turn.y, turn.z, turn.w],
    }];
  });
}

/** The shown key layout the canvas last published (null while none is mounted): the app's Align reads it. */
export const readShownKeyPoses = (): ShownKeyPoses | null => shownKeyPoses;

/** The zero and frame-aware steps' key frames from the shown key layout (empty while no canvas is mounted). */
export const shownSelectionKeyFrames: SelectionMemberFrames = (keyIds) =>
  (shownKeyPoses ? shownKeyFramesOf(keyIds, shownKeyPoses) : []);

/** `rotateSelection`'s `poses` from the shown key layout (the Q / E steps, the nudge card's rotation buttons). */
export const shownSelectionGroupPoses: SelectionGroupPoses = (keyIds, anchorId) =>
  (shownKeyPoses ? shownGroupPosesOf(keyIds, [], anchorId, shownKeyPoses) : null);
