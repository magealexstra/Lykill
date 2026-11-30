/**
 * mountToWall.export.ts -- THE EXPORT'S ADJUST (the gate's `adjust`): a flat half's walls (`case_walls`, the sidewalls
 * with their sleeves, their arms and the arms' fill, and the bosses as the walls join made them: what the screen holds)
 * as they print, each wall part's body set into its sleeve (`withPartBodies`, `mountToWall.setIn.ts`, after every
 * other boolean), a part set into its wall (`WallFace.embedMm`) unioned at its seat. The sculpted case is its build's printed solid, which sets its parts in itself (`realSolidOf`: the
 * arms on its walls, the bodies in their sleeves in `printed`); every other body prints as it is.
 *
 * The parts are read where the export is made: each half's reports (the geometry store's `wallMountsLeft` /
 * `wallMountsRight`: the seats and the live check's word that the cut can be made), each part's option (its folder's
 * band, arm roots and wall figures) and its mount as loaded (`loadPartMountAsset`, once per mount in the app). So the adjust is made
 * once the mounts are read (`partsSetInAdjust`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { ManifoldToplevel } from 'manifold-3d';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { useGeometryStore } from '@/stores/geometryStore';
import { bufferGeometryToManifold, manifoldMeshToBufferGeometry } from '../manifold';
import { loadPartMountAsset } from './mountToWall.asset';
import { seatedArmsOf } from './mountToWall.arms';
import { seatedBandOf } from './mountToWall.band';
import { isJoined, setInPartsOf, withPartBodies, type SetInPart } from './mountToWall.setIn';
import { partOptionNow, partWallFitNow } from './mountToWall.standing';
import { seatBoxOf } from './mountToWall.box';

/** The export's body slot the parts are set into: the flat walls. */
const WALLS_SLOT = 'case_walls';

/** `side`'s parts as the export sets them in: each part the live check said can be cut, its instance read from `k`,
 * with its mount as loaded. */
async function setInPartsNow(k: KeyboardState, side: 'left' | 'right'): Promise<SetInPart[]> {
  const reports = Object.values(useGeometryStore.getState()[side === 'right' ? 'wallMountsRight' : 'wallMountsLeft']);
  const parts = await Promise.all(reports.filter((r) => r.canCut).map(async (r) => {
    const option = partOptionNow(k, r.id);
    const spec = option?.mount;
    const box = option ? seatBoxOf(option) : null;
    const wallFit = partWallFitNow(k, { id: r.id, side });
    if (!option || !spec || !box || 'missing' in box || !wallFit) return null;
    const asset = await loadPartMountAsset(spec);
    return { id: r.id, partName: r.partName, label: r.label, box, band: seatedBandOf(spec), arms: seatedArmsOf(spec), mesh: asset.mesh, wallFit, face: spec.wallFace };
  }));
  return setInPartsOf(parts.flatMap((p) => (p ? [p] : [])), reports).filter(isJoined);
}

/**
 * The export's adjust for one body (see the header), with both halves' parts read first. A geometry made (new,
 * non-indexed) is pushed on `made` for the caller to dispose once written.
 */
export async function partsSetInAdjust(k: KeyboardState, mf: ManifoldToplevel, made: THREE.BufferGeometry[]) {
  const parts = { left: await setInPartsNow(k, 'left'), right: await setInPartsNow(k, 'right') };
  // A body is set in once: the export reads the walls as they print (`shellExport.finalWalls.ts`) and then writes them,
  // both through this adjust.
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  return (geometry: THREE.BufferGeometry, side: 'left' | 'right', slot: string): THREE.BufferGeometry => {
    if (slot !== WALLS_SLOT || parts[side].length === 0) return geometry;
    const already = done.get(geometry);
    if (already) return already;
    const solid = bufferGeometryToManifold(geometry, mf);
    let set: ReturnType<typeof withPartBodies> | null = null;
    try {
      set = withPartBodies(mf, solid, parts[side], false);
      const indexed = manifoldMeshToBufferGeometry(set.getMesh());
      const out = indexed.index ? indexed.toNonIndexed() : indexed;
      if (out !== indexed) indexed.dispose();
      out.computeVertexNormals();
      made.push(out);
      done.set(geometry, out);
      return out;
    } finally {
      solid.delete();
      set?.delete();
    }
  };
}
