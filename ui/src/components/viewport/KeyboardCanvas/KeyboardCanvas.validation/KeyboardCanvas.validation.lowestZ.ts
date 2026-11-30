/**
 * KeyboardCanvas.validation.lowestZ -- the lowest z a half's built case reaches, published for the desk lift: the scene
 * is raised so the case's lowest point stands on the grid.
 *
 * The public API is re-exported from `index.ts`.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGeometryStore } from '@/stores/geometryStore';
import { useBoardStore } from '@/stores/boardStore';

/** A half's transform, as its case mesh is drawn under it. */
interface CaseMeshTransform {
  position: [number, number, number];
  rotation: [number, number, number];
  scale?: [number, number, number];
}

/** The lowest z the bodies reach under `transform` (the scene before the desk lift), or null with none built. */
function lowestZUnder(bodies: ReadonlyArray<THREE.BufferGeometry | null | undefined>, transform: CaseMeshTransform): number | null {
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...transform.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...transform.rotation)),
    new THREE.Vector3(...(transform.scale ?? [1, 1, 1])),
  );
  const e = matrix.elements;
  let lowest = Infinity;
  for (const body of bodies) {
    const position = body?.getAttribute('position');
    if (!position) continue;
    for (let i = 0; i < position.count; i++) {
      lowest = Math.min(lowest, e[2] * position.getX(i) + e[6] * position.getY(i) + e[10] * position.getZ(i) + e[14]);
    }
  }
  return Number.isFinite(lowest) ? lowest : null;
}

/**
 * Publishes the lowest z a half's built case reaches (every body it built, shown or hidden: a display toggle does not
 * move the desk) for the desk lift (`useViewportValidation`). A half standing on a tenting wedge publishes the
 * wedge's bottom instead (`standZ`, in the half's desk frame, whose turn is about Z alone): the wedge is what meets
 * the desk, whatever of the case hangs lower. A half that builds nothing publishes nothing while the board is the one
 * its last figure was built for, so the store keeps that value and the lift holds through a rebuild; on another board
 * the figure is cleared (the lift is then none).
 */
export function usePublishCaseLowestZ(
  side: 'left' | 'right',
  bodies: ReadonlyArray<THREE.BufferGeometry | null | undefined>,
  transform: CaseMeshTransform,
  standZ: number | null = null,
): void {
  const lowest = useMemo(
    () => (standZ === null ? lowestZUnder(bodies, transform) : transform.position[2] + standZ),
    // The bodies by identity, one by one: the caller's list is a fresh array each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [...bodies, transform.position, transform.rotation, transform.scale, standZ],
  );
  const boardId = useBoardStore((s) => s.activeBoardId);
  useEffect(() => {
    const key = side === 'right' ? 'caseLowestZRight' : 'caseLowestZLeft';
    if (lowest === null) {
      // Nothing built: the lift holds through a rebuild of the same board, but a figure that is another board's is
      // dropped, so the scene is never lifted by a case that is gone.
      if (publishedFor[side] !== boardId && useGeometryStore.getState()[key] !== null) useGeometryStore.setState({ [key]: null });
      return;
    }
    publishedFor[side] = boardId;
    if (useGeometryStore.getState()[key] !== lowest) useGeometryStore.setState({ [key]: lowest });
  }, [side, lowest, boardId]);
}

/** The board each half's published figure was built for. */
const publishedFor: Record<'left' | 'right', string | null> = { left: null, right: null };
