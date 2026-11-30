/**
 * Handedness Mirroring & Viewport Assembly Transformation Engine.
 *
 * Implements rigid body bilateral mirroring preserving matrix determinant strictly +1,
 * Dynamic Closest-Corner Euclidean Distance Spacing Solver with calibrated split clearance,
 * and zero-negative-scale transformations ensuring outward-facing polygon normals
 * and non-reversed keycap legends.
 *
 * The split distance is measured from the built case, not only the keys. Once a half's
 * case has built, its outline (the flat outline's outer loops) is published to
 * `geometryStore`; `useBuiltHalfOutlines` reads it back and `computeAssemblyCentering` places the halves so the
 * innermost points of those outlines, rotated by the split angle and the tenting as the keys are, stand the split
 * distance apart. Before the case has built (first load), the keys and the MCU bay are the envelope; the centering re-runs when the outline lands. The outline is in each half's own frame and depends on
 * nothing this places, so reading it back cannot feed itself.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import type { KeyNode } from '@/types/keyboardTypes';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { mcuStandOf } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { controllerOf } from '@/data/wallPartKinds';
import { insideLoop } from '@/components/viewport/shell/outline2d';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';

export interface HalfTransform {
  position: [number, number, number];
  /**
   * Full composed orientation: split angle (Z) and tenting (Y) together. Everything that should visually
   * follow the keys -- the key/switch group, the case shell, the compass,
   * the selection/border/fastener gizmos -- reads this.
   */
  rotation: [number, number, number];
  /**
   * Split angle only, with zero tenting -- for the handful of physical
   * desk-contacting accessories (wrist rest, tenting wedge) that must stay
   * flush with the desk regardless of how far the keywell above them tents.
   */
  deskRotation: [number, number, number];
  scale: [number, number, number];
}

/** A plan point of a built outline, in the half's own frame. */
interface BuiltOutlinePoint {
  x: number;
  y: number;
}

/** One loop of a half's built case in its own frame. */
interface BuiltOutlineLoop {
  points: readonly BuiltOutlinePoint[];
  /** The height the loop stands at in the half's frame, mm; read only under tenting. */
  z: number;
}

/** Each half's built case outline loops; an empty list for a half that has not built (or has no case). */
export interface BuiltHalfOutlines {
  left: readonly BuiltOutlineLoop[];
  right: readonly BuiltOutlineLoop[];
}

interface AssemblyCenteringResult {
  leftHalfTransform: HalfTransform;
  rightHalfTransform: HalfTransform;
  leftBoundingBox: [number, number, number, number, number, number];
  rightBoundingBox: [number, number, number, number, number, number];
  innerSeparation: number;
}

/**
 * Computes all 3D boundary vertices of a keyboard half, including:
 * 1. Switch socket & keycap 3D corners for each KeyNode (accounting for unit width, socket depth, keycap height, and SO(3) Euler rotations).
 * 2. The MCU's box (Pro Micro / Nice!Nano / RP2040), when the active board has a stand for it (`mcuStandOf`): the bay,
 *    footprint or mark the board's controller in `parts` names.
 */
function computeHalfVertices(
  nodes: KeyNode[],
  columnSpacing: number,
  rowSpacing: number,
  activeBoardId: string | null | undefined,
  side: 'left' | 'right',
  parts: readonly PartInstance[],
): THREE.Vector3[] {
  const vertices: THREE.Vector3[] = [];
  const halfRow = rowSpacing / 2;
  const switchSocketDepth = -5.0;
  const keycapTopHeight = 8.0;

  // 1. Key Switches and Keycaps 3D corner vertices
  for (const node of nodes) {
    const [px, py, pz] = node.position;
    const [rx, ry, rz] = node.rotation;
    const unitWidth = node.unitWidth || 1.0;
    const halfCol = (unitWidth * columnSpacing) / 2;

    const euler = new THREE.Euler(rx, ry, rz, 'XYZ');
    const rotMat = new THREE.Matrix4().makeRotationFromEuler(euler);

    // 8 local bounding box corners of the keycap and switch socket
    const localCorners: THREE.Vector3[] = [
      new THREE.Vector3(-halfCol, -halfRow, switchSocketDepth),
      new THREE.Vector3(halfCol, -halfRow, switchSocketDepth),
      new THREE.Vector3(halfCol, halfRow, switchSocketDepth),
      new THREE.Vector3(-halfCol, halfRow, switchSocketDepth),
      new THREE.Vector3(-halfCol, -halfRow, keycapTopHeight),
      new THREE.Vector3(halfCol, -halfRow, keycapTopHeight),
      new THREE.Vector3(halfCol, halfRow, keycapTopHeight),
      new THREE.Vector3(-halfCol, halfRow, keycapTopHeight),
    ];

    for (const corner of localCorners) {
      corner.applyMatrix4(rotMat);
      vertices.push(new THREE.Vector3(corner.x + px, corner.y + py, corner.z + pz));
    }
  }

  // 2. The MCU bay's boundary vertices
  if (activeBoardId) {
    const activeBoard = useBoardStore.getState().activeBoard;

    if (activeBoard) {
      const mcuStand = mcuStandOf(activeBoard, side, controllerOf(parts)?.footprint);

      if (mcuStand) {
        const mcuX = mcuStand.x;
        const mcuY = mcuStand.y;
        const mcuHalfW = 18.0 / 2;
        const mcuHalfL = 33.5 / 2;
        const mcuH = 4.5;

        vertices.push(
          new THREE.Vector3(mcuX - mcuHalfW, mcuY - mcuHalfL, 0),
          new THREE.Vector3(mcuX + mcuHalfW, mcuY - mcuHalfL, 0),
          new THREE.Vector3(mcuX + mcuHalfW, mcuY + mcuHalfL, 0),
          new THREE.Vector3(mcuX - mcuHalfW, mcuY + mcuHalfL, 0),
          new THREE.Vector3(mcuX - mcuHalfW, mcuY - mcuHalfL, mcuH),
          new THREE.Vector3(mcuX + mcuHalfW, mcuY - mcuHalfL, mcuH),
          new THREE.Vector3(mcuX + mcuHalfW, mcuY + mcuHalfL, mcuH),
          new THREE.Vector3(mcuX - mcuHalfW, mcuY + mcuHalfL, mcuH)
        );
      }
    }
  }

  return vertices;
}

/**
 * Computes tight Axis-Aligned Bounding Box (AABB) [minX, maxX, minY, maxY, minZ, maxZ] from a list of vertices.
 */
function computeBoundingBoxFromVertices(
  vertices: THREE.Vector3[]
): [number, number, number, number, number, number] {
  if (vertices.length === 0) {
    return [0, 0, 0, 0, 0, 0];
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const v of vertices) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }

  return [minX, maxX, minY, maxY, minZ, maxZ];
}

/**
 * Composes a half's full rotation as Rz(splitAngle_rad) * Rx(tilt_rad) * Ry(tentingTerm_rad): the split angle
 * outermost, then the tilt about the desk's short axis, the tent innermost (the tenting wedge's desk turn,
 * `deskTurnOf`), decomposed back into an 'XYZ' Euler triple (the convention every composed rotation matrix uses when it
 * becomes a KeyNode/HalfTransform rotation).
 *
 * The order is not a free choice: matrix multiplication does not commute, and the keys are posed with tenting
 * (about the half's local Y axis) inside the half's tilt and split rotation, so
 * World = R_half(splitAngle) * Rx(tilt) * [Ry(tenting) * Rest].
 *
 * `tentingTerm_rad` carries the per-side sign already (negative for left, positive for right): mirroring a Y-axis
 * rotation flips its sign, as it does for the split angle. `tilt_rad` is the same on both sides.
 */
function composeHalfRotation(
  splitAngle_rad: number,
  tentingTerm_rad: number,
  tilt_rad: number,
): [number, number, number] {
  const quat = new THREE.Quaternion().setFromRotationMatrix(halfRotationMatrix(splitAngle_rad, tentingTerm_rad, tilt_rad));
  const euler = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
  return [euler.x, euler.y, euler.z];
}

/** Rz(splitAngle) * Rx(tilt) * Ry(tenting): the half's rotation as a matrix (`composeHalfRotation`'s order). The tilt
 * is the same on both halves (a mirror across X keeps a turn about X). */
function halfRotationMatrix(splitAngle_rad: number, tentingTerm_rad: number, tilt_rad: number): THREE.Matrix4 {
  const splitMat = new THREE.Matrix4().makeRotationZ(splitAngle_rad);
  const tiltMat = new THREE.Matrix4().makeRotationX(tilt_rad);
  const tentingMat = new THREE.Matrix4().makeRotationY(tentingTerm_rad);
  return new THREE.Matrix4().multiplyMatrices(splitMat, tiltMat).multiply(tentingMat);
}

/** X of `(x, y, z)` under the rotation `m` (the first row of its 3x3 part). */
const rotatedX = (m: THREE.Matrix4, x: number, y: number, z: number): number => {
  const e = m.elements;
  return e[0] * x + e[4] * y + e[8] * z;
};

/**
 * The loops of a half's built outline that belong to the keys shown: none unless every key centre stands inside
 * one of them. A loop published for an earlier layout (a board just switched, a row just added, before the case
 * has rebuilt) is left out until the rebuilt one lands, so the keys alone place the half meanwhile.
 */
function loopsForNodes(loops: readonly BuiltOutlineLoop[] | undefined, nodes: readonly KeyNode[]): readonly BuiltOutlineLoop[] {
  const usable = (loops ?? []).filter((l) => l.points.length >= 3);
  if (usable.length === 0 || nodes.length === 0) return [];
  const fits = nodes.every((n) => usable.some((l) => insideLoop(l.points, n.position[0], n.position[1])));
  return fits ? usable : [];
}

/**
 * The innermost rotated X of a half: its key envelope and its built outline loops under the half's rotation `m`,
 * each loop's point as it stands. `sign` +1 for the left half (inboard is +X, the largest), -1 for the right
 * (inboard is -X, the smallest).
 */
function innermostRotatedX(
  vertices: readonly THREE.Vector3[],
  loops: readonly BuiltOutlineLoop[],
  m: THREE.Matrix4,
  sign: 1 | -1,
): number {
  let best = -Infinity;
  for (const v of vertices) best = Math.max(best, sign * rotatedX(m, v.x, v.y, v.z));
  for (const loop of loops) {
    for (const p of loop.points) best = Math.max(best, sign * rotatedX(m, p.x, p.y, loop.z));
  }
  return sign * best;
}

/**
 * Dynamic Closest-Corner Euclidean Distance Spacing Solver & Viewport Centering Engine.
 *
 * For any keyboard layout (a flat PCB board or a custom 3D contoured one):
 * 1. Computes the full 3D/2D vertex envelope of the left and right halves (switches, MCU bay), and
 *    with it each half's built case outline once it has built (`builtOutlines`: the flat outline's outer
 *    loops), each half's loops kept only while every key
 *    centre stands inside one of them (`loopsForNodes`).
 * 2. Identifies the innermost vertex / boundary feature under each half's full rotation (split angle and tenting,
 *    `halfRotationMatrix`, the rotation the half is drawn with):
 *    - Left half inboard edge: maximum rotated X coordinate (pInnerXLeft).
 *    - Right half inboard edge: minimum rotated X coordinate (pInnerXRight).
 * 3. Places the Left and Right halves with symmetric lateral reflection such that the clearance between the two
 *    closest physical points of the Left and Right halves is splitDistance.
 * 4. Exact formula:
 *    leftX = -pInnerXLeft - (splitDistance / 2)
 *    rightX = -pInnerXRight + (splitDistance / 2)
 * The vertical centre (Y, Z) is the keys' alone, so the halves do not shift up or down when the outline lands.
 * With one half in play there is nothing to gap against: that half is centred on its keys.
 * `tentDeg` and `tiltDeg` are the halves' tent and tilt as the flat side acts on them (`selectFlatTentDeg`,
 * `selectFlatTiltDeg`: 0 with the wedge off).
 */
export function computeAssemblyCentering(
  leftNodes: KeyNode[],
  rightNodes: KeyNode[],
  isSplit: boolean,
  splitDistance: number,
  splitAngle_deg: number,
  columnSpacing: number,
  rowSpacing: number,
  activeBoardId: string | null | undefined,
  tentDeg: number,
  tiltDeg: number,
  builtOutlines: BuiltHalfOutlines | null,
  parts: readonly PartInstance[],
): AssemblyCenteringResult {
  // 1. Compute full 3D vertex extents for both halves with explicit handedness
  const leftVertices = computeHalfVertices(
    leftNodes,
    columnSpacing,
    rowSpacing,
    activeBoardId,
    'left',
    parts,
  );
  const rightVertices = computeHalfVertices(
    rightNodes,
    columnSpacing,
    rowSpacing,
    activeBoardId,
    'right',
    parts,
  );

  const leftBB = computeBoundingBoxFromVertices(leftVertices);
  const rightBB = computeBoundingBoxFromVertices(rightVertices);

  const [lx_min, lx_max, ly_min, ly_max, lz_min, lz_max] = leftBB;
  const [rx_min, rx_max, ry_min, ry_max, rz_min, rz_max] = rightBB;

  const tenting_rad = (tentDeg * Math.PI) / 180;
  const tilt_rad = (tiltDeg * Math.PI) / 180;

  if (leftVertices.length === 0 && rightVertices.length === 0) {
    return {
      leftHalfTransform: { position: [0, 0, 0], rotation: [0, 0, 0], deskRotation: [0, 0, 0], scale: [1, 1, 1] },
      rightHalfTransform: { position: [0, 0, 0], rotation: [0, 0, 0], deskRotation: [0, 0, 0], scale: [1, 1, 1] },
      leftBoundingBox: [0, 0, 0, 0, 0, 0],
      rightBoundingBox: [0, 0, 0, 0, 0, 0],
      innerSeparation: 0,
    };
  }

  if (rightVertices.length === 0 && leftVertices.length > 0) {
    const cX = (lx_min + lx_max) / 2;
    const cY = (ly_min + ly_max) / 2;
    const cZ = (lz_min + lz_max) / 2;
    return {
      leftHalfTransform: {
        position: [-cX, -cY, -cZ],
        rotation: composeHalfRotation(0, -tenting_rad, tilt_rad),
        deskRotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      rightHalfTransform: { position: [0, 0, 0], rotation: [0, 0, 0], deskRotation: [0, 0, 0], scale: [1, 1, 1] },
      leftBoundingBox: leftBB,
      rightBoundingBox: rightBB,
      innerSeparation: 0,
    };
  }

  if (leftVertices.length === 0 && rightVertices.length > 0) {
    const cX = (rx_min + rx_max) / 2;
    const cY = (ry_min + ry_max) / 2;
    const cZ = (rz_min + rz_max) / 2;
    return {
      leftHalfTransform: { position: [0, 0, 0], rotation: [0, 0, 0], deskRotation: [0, 0, 0], scale: [1, 1, 1] },
      rightHalfTransform: {
        position: [-cX, -cY, -cZ],
        rotation: composeHalfRotation(0, tenting_rad, tilt_rad),
        deskRotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      leftBoundingBox: leftBB,
      rightBoundingBox: rightBB,
      innerSeparation: 0,
    };
  }

  const CY = (Math.min(ly_min, ry_min) + Math.max(ly_max, ry_max)) / 2;
  const CZ = (Math.min(lz_min, rz_min) + Math.max(lz_max, rz_max)) / 2;

  // 3D assembly viewport transforms are permanently locked to symmetric split distance spacing.
  // Selecting 'left' or 'right' in EditKeyTab filters selection/parameters only and never collapses viewport centering.
  const clearance = isSplit ? splitDistance : 0.0;
  const splitAngle_rad = isSplit ? (splitAngle_deg * Math.PI) / 180 : 0.0;

  // Dynamic Closest-Corner Euclidean Distance Spacing Solver, under each half's own rotation: on the left half
  // inboard features are at positive X (the largest rotated X), on the right at negative X (the smallest). Both
  // halves have vertices here (the one-half cases returned above).
  const pInnerXLeft = innermostRotatedX(
    leftVertices, loopsForNodes(builtOutlines?.left, leftNodes), halfRotationMatrix(-splitAngle_rad, -tenting_rad, tilt_rad), 1
  );
  const pInnerXRight = innermostRotatedX(
    rightVertices, loopsForNodes(builtOutlines?.right, rightNodes), halfRotationMatrix(splitAngle_rad, tenting_rad, tilt_rad), -1
  );

  // Exact Euclidean clearance offset formula:
  // Left half positioned at leftPosX such that max X is at -clearance / 2
  // Right half positioned at rightPosX such that min X is at +clearance / 2
  const leftPosX = -pInnerXLeft - clearance / 2;
  const rightPosX = -pInnerXRight + clearance / 2;

  const leftT: HalfTransform = {
    position: [leftPosX, -CY, -CZ],
    rotation: composeHalfRotation(-splitAngle_rad, -tenting_rad, tilt_rad),
    deskRotation: [0, 0, -splitAngle_rad],
    scale: [1, 1, 1],
  };

  const rightT: HalfTransform = {
    position: [rightPosX, -CY, -CZ],
    rotation: composeHalfRotation(splitAngle_rad, tenting_rad, tilt_rad),
    deskRotation: [0, 0, splitAngle_rad],
    scale: [1, 1, 1],
  };

  return {
    leftHalfTransform: leftT,
    rightHalfTransform: rightT,
    leftBoundingBox: leftBB,
    rightBoundingBox: rightBB,
    innerSeparation: clearance,
  };
}

/** A half's published case as outline loops: the flat half's plate outline and its walls' bottom loop
 * (the widest, drafted out and stepped round the bosses). None before the case has built, and none on a sculpted
 * half, whose footprint is read as it is published. */
function builtLoopsOf(
  plate: { outer: readonly BuiltOutlinePoint[] } | null,
  bottom: { outer: readonly BuiltOutlinePoint[] } | null,
): BuiltOutlineLoop[] {
  const loops: BuiltOutlineLoop[] = [];
  if (plate) loops.push({ points: plate.outer, z: 0 });
  if (bottom) loops.push({ points: bottom.outer, z: 0 });
  return loops;
}

/**
 * Each half's built case outline as the centering reads it, from `geometryStore`, where each half's
 * case hook publishes it once built (`plateOutline{Side}` and `wallBottomOutline{Side}` from the flat engine; the
 * sculpted engine's `sculptedFootprint{Side}`, the drawn case's hull per height band).
 * A new value when either is republished, so the centering re-runs when the outline lands.
 */
export function useBuiltHalfOutlines(): BuiltHalfOutlines {
  const plateLeft = useGeometryStore((g) => g.plateOutlineLeft);
  const plateRight = useGeometryStore((g) => g.plateOutlineRight);
  const bottomLeft = useGeometryStore((g) => g.wallBottomOutlineLeft);
  const bottomRight = useGeometryStore((g) => g.wallBottomOutlineRight);
  const footprintLeft = useGeometryStore((g) => g.sculptedFootprintLeft);
  const footprintRight = useGeometryStore((g) => g.sculptedFootprintRight);
  return useMemo(() => ({
    left: [...builtLoopsOf(plateLeft, bottomLeft), ...(footprintLeft ?? [])],
    right: [...builtLoopsOf(plateRight, bottomRight), ...(footprintRight ?? [])],
  }), [plateLeft, plateRight, bottomLeft, bottomRight, footprintLeft, footprintRight]);
}
