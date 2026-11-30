/**
 * flatEdits.gizmoFrame.ts -- the frames the edit gizmos draw and drag in.
 *
 * Both gizmos draw in a half's own frame (the dots and holes are plan positions on that half) and
 * drag in world space (drei's `TransformControls`), so both need the half's world matrix and its
 * inverse, and both need the two datums a dot sits at: the plate top (the socket collar datum) and
 * the case floor (the wall bottom, the bumpons).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import { selectIsPcbRendered, useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { useBoardStore } from '@/stores/boardStore';
import type { KeyNode } from '@/types/keyboardTypes';
import { pcbThicknessMmFor } from '@/types/lykillBoard';
import type { HalfTransform } from '../../assemblyViewerTransforms';
import { resolveCaseFloorDatumZ, resolveFlatWallTopZ } from '../../enclosure';
import { resolvePlateTopDatumZ } from '../../shell/socketSolid/socketSolid.criticalPoints';
import { wallHeightMinFor } from './flatEdits.caseStack';

/** A half's world matrix (identity when the half has no transform). */
export function halfMatrixOf(transform: HalfTransform | undefined): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  if (!transform) return m;
  const euler = new THREE.Euler(...transform.rotation, 'XYZ');
  return m.compose(
    new THREE.Vector3(...transform.position),
    new THREE.Quaternion().setFromEuler(euler),
    new THREE.Vector3(...transform.scale)
  );
}

/** A point in a half's own frame from a world position. */
export function toHalfLocal(world: THREE.Vector3, transform: HalfTransform | undefined): THREE.Vector3 {
  return world.clone().applyMatrix4(halfMatrixOf(transform).invert());
}

/** A world position from a point in a half's own frame. */
export function toWorld(local: THREE.Vector3, transform: HalfTransform | undefined): THREE.Vector3 {
  return local.clone().applyMatrix4(halfMatrixOf(transform));
}

/**
 * The plate top: the board socket's top face the plate and the walls are built to (`resolvePlateTopDatumZ`), so a dot
 * sits on the plate's own top face.
 */
export function usePlateTopZ(): number {
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const switchType = useKeyboardStore((s) => s.switchType);
  const socketVariant = useKeyboardStore((s) => s.socketVariant);
  const plateZDelta = useKeyboardStore((s) => s.plateZDelta);
  return useMemo(
    () => resolvePlateTopDatumZ(useStandardPcb, switchType, socketVariant, plateZDelta),
    [useStandardPcb, switchType, socketVariant, plateZDelta]
  );
}

/**
 * The case floor under a half: the one floor rule `CaseMeshRenderer` uses (`resolveCaseFloorDatumZ`),
 * in the half's own frame, lowered by the raise the half was built with for its bosses
 * (`geometryStore.wallRaiseMm{Side}`), so a dot sits on the floor the half stands on.
 */
export function useCaseFloorZ(nodes: KeyNode[], side: 'left' | 'right'): number {
  const wallRaiseMm = useGeometryStore((g) => (side === 'right' ? g.wallRaiseMmRight : g.wallRaiseMmLeft));
  // The flat engine's floor rule reads the wall's top; any other engine's half has none.
  const isFlatHalf = useGeometryStore((g) => (side === 'right' ? g.halfEngineRight : g.halfEngineLeft) === 'flat');
  // The board's own thickness for this half, as `CaseMeshRenderer` reads it.
  const pcbThicknessMm = useBoardStore((b) => pcbThicknessMmFor(b.activeBoard, side));
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const isCustomErgoUnlocked = useKeyboardStore((s) => s.isCustomErgoUnlocked);
  const switchType = useKeyboardStore((s) => s.switchType);
  const socketVariant = useKeyboardStore((s) => s.socketVariant);
  const underPcbClearanceMm = useKeyboardStore((s) => s.underPcbClearanceMm);
  const baseplateThicknessMm = useKeyboardStore((s) => s.baseplateThicknessMm);
  const minCavityHeightMm = useKeyboardStore((s) => s.minCavityHeightMm);
  const plateZDelta = useKeyboardStore((s) => s.plateZDelta);
  const rimThicknessMm = useKeyboardStore((s) => s.rimThicknessMm);
  // The walls tall enough for the screw bosses, as `CaseMeshRenderer` builds them.
  const wallHeightMinMm = useKeyboardStore((s) => wallHeightMinFor({ ...s, baseplateFastenerMode: s.fastenerMode, hasPcb: selectIsPcbRendered(s) }));
  return useMemo(() => -wallRaiseMm + resolveCaseFloorDatumZ({
    isPcbRendered: selectIsPcbRendered({ useStandardPcb, isCustomErgoUnlocked }),
    nodes,
    switchType,
    pcbThicknessMm,
    underPcbClearanceMm,
    baseplateThicknessMm,
    minCavityHeightMm,
    socketVariant,
    wallTopZ: isFlatHalf ? resolveFlatWallTopZ({ useStandardPcb, switchType, plateZDelta, socketVariant, rimThicknessMm }) : undefined,
    wallHeightMinMm,
  }), [
    useStandardPcb, isCustomErgoUnlocked, nodes, switchType, pcbThicknessMm, underPcbClearanceMm,
    baseplateThicknessMm, minCavityHeightMm, socketVariant, plateZDelta, rimThicknessMm, wallHeightMinMm, wallRaiseMm, isFlatHalf,
  ]);
}
