/**
 * SelectionGizmo.parts -- the selected parts as the gizmo reads them: where a part's seat point stands in its half's
 * frame (the pivot it turns about, the gizmo's place on it), its frames, and its constraint. A part's pose is the node's
 * own, ONE POSE: the engine's posed seat (`partSeatPoseNow`, the same answer `usePartSeatPose` gives) moved in to its
 * sleeve's stop as the node draws it (`drawnPartPose`), read outside React; the hook hands the readers out anew whenever
 * a store slice the pose is read from changes (the seats, what the engine built, the walls it built on), so the memos
 * that hold a part's frame, category or pivot recompute with it and the anchor never stays where the part is not. A part set in the faceplate (either engine) always has a pose once its engine resolved it: its seat
 * in the frame of the key it rides, its frames that key's.
 *
 * THE DRAG PLANE OF A PART IN THE FACEPLATE (`partDragNormalOf`): the face of the key it rides where the drag begins, in
 * the scene, fixed for the drag. The pointer is read on it, so its travel lies along the surface the part was grabbed on,
 * and the writer moves the part rigidly by that travel in its key's frame (`mountToWall.move.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { drawnPartPose, partSeatPoseNow } from '../mountToWall/mountToWall.hook';
import { attachCentreOf } from '../mountToWall/mountToWall.snap';
import { faceplatePartNow, partCategoryOf, type PartCategory } from '../mountToWall/mountToWall.standing';
import type { HalfTransform } from '../assemblyViewerTransforms';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { SelectionMemberFrame } from '@/types/keyboardTypes.selectionSet';
import { shownPartFrameOf } from './SelectionGizmo.group';
import type { ShownKeyPoses, ShownPartPivot } from './SelectionGizmo.shownKeys';
import { frameNormalOf } from '../mountToWall/mountToWall.faceplatePlan';

/** What the gizmo reads of a part: its pivot, its frames as the shown layout has them, and its constraint. */
export interface PartReads {
  pivotOf: ShownPartPivot;
  frameOf: (part: SelectedPart, shown: ShownKeyPoses) => SelectionMemberFrame | null;
  categoryOf: (part: SelectedPart) => PartCategory;
}

/** The readers of a part, new whenever a part's pose may have changed. */
export function usePartReads(): PartReads {
  const leftBuilt = useGeometryStore((g) => g.wallMountsLeft);
  const rightBuilt = useGeometryStore((g) => g.wallMountsRight);
  const leftWalls = useGeometryStore((g) => g.partWallsLeft);
  const rightWalls = useGeometryStore((g) => g.partWallsRight);
  const leftPlate = useGeometryStore((g) => g.faceplatePartsLeft);
  const rightPlate = useGeometryStore((g) => g.faceplatePartsRight);
  const parts = useKeyboardStore((s) => s.parts);
  const seats = useKeyboardStore((s) => s.partSeatsByBoard);
  const switchType = useKeyboardStore((s) => s.switchType);
  const board = useBoardStore((s) => s.activeBoard);
  // The slices above are what the pose is read from; the readers themselves read the stores as they stand.
  return useMemo((): PartReads => ({
    pivotOf: (part) => {
      const posed = partSeatPoseNow(part.id, part.side);
      const drawn = posed ? drawnPartPose(posed) : null;
      if (!posed || !drawn) return null;
      const at = attachCentreOf(drawn, posed.box);
      return [at.x, at.y, at.z];
    },
    frameOf: (part, shown) => shownPartFrameOf(useKeyboardStore.getState(), part, shown),
    categoryOf: (part) => partCategoryOf(useKeyboardStore.getState(), part),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [leftBuilt, rightBuilt, leftWalls, rightWalls, leftPlate, rightPlate, parts, seats, switchType, board]);
}

/** The scene's normal of the drag plane of `part` (see the header): the face of the key it rides, turned by its half's
 * transform; `null` for a part not in the faceplate (its drag plane is the anchor's own). */
export function partDragNormalOf(part: SelectedPart, half: HalfTransform): THREE.Vector3 | null {
  const inPlate = faceplatePartNow(useKeyboardStore.getState(), part);
  if (!inPlate) return null;
  // A normal is carried by the inverse transpose: through the half's scale inverted, then its turn.
  const { x: nx, y: ny, z: nz } = frameNormalOf(inPlate.frame);
  const [sx, sy, sz] = half.scale;
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...half.rotation, 'XYZ'));
  return new THREE.Vector3(nx / sx, ny / sy, nz / sz).normalize().applyQuaternion(turn);
}
