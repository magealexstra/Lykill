/**
 * useEnclosureGeometries.sidewallLoft.ts -- the flat half's wall skirt, lofted from its paired outer rings.
 *
 * Builds the watertight sidewall skirt enclosing a flat half: lofted between the wall's top outer ring
 * (the edited plate outline) and its bottom outer ring (that outline carried down by the draft, with
 * the wall-bottom edits applied), each with its inner ring one wall thickness in.
 * The two outer rings arrive paired vertex for vertex from `buildSideEnclosure`
 * (`flat/flatEdits/flatEdits.wallBottom.ts`), which is the one place the bottom ring is derived; this
 * file only lofts them.
 *
 * With an alignment ledge the baseplate sits inside the wall under a ridge (`enclosure/baseplateGenerator.ts`
 * holds the numbers both engines read). Bottom up:
 *   - the wall's bottom: the annulus from the bottom outer ring in to its inner ring, `WALL_DESK_GAP_MM`
 *     over the floor, so the wall rests on the baseplate and never on the desk;
 *   - both faces straight up from there, the full wall thickness, to the chamfer's top;
 *   - the ridge on the inner face: its underside at the baseplate's top (the floor plus its thickness),
 *     `RIDGE_OUT_MM` out from the face; its inner face `RIDGE_TALL_MM` tall; then a 45-degree chamfer back
 *     up to the wall's inner face, which it meets `RIDGE_CHAMFER_TOP_MM` over the baseplate's top;
 *   - the wall lofted from the chamfer's top to the plate, both faces.
 * The faces stand vertical up to the chamfer's top so the wall keeps its thickness behind the ridge however
 * far a wall-bottom edit pushes the bottom ring (lofted from the floor, a push would lean the outer face
 * through the skin). The inner ring and the ridge are inset
 * from the bottom ring with `offsetRingUnfolded`, as the baseplate's edge is, so they follow each other
 * under wall-bottom edits. The flat case prints turned over, so the ridge's underside faces up on the bed.
 *
 * The keyed reliefs: each baseplate hardware column stands
 * under its boss inside the ridge's footprint, and the ridge is cut round it with `COLUMN_KEY_CLEARANCE_MM`
 * all round (`keyFlatRidge`, the relief solid both engines' ridges cut, `manifold/manifoldBaseplate.ts`
 * `columnKeyReliefSolid`), before the bosses are unioned on, so each boss fills its own disc of the relief
 * down to its seat. Under a baseplate boss the relief is the 45-degree cone. The ridge has no pad round a
 * boss: the boss stands through the plain ridge and unions with it and the wall behind it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec2 } from 'manifold-3d';
import { offsetRingUnfolded } from '../../enclosure';
import { RIDGE_CHAMFER_TOP_MM, RIDGE_OUT_MM, RIDGE_TALL_MM } from '../../enclosure/baseplateGenerator';
import { bufferGeometryToManifold, columnKeyReliefSolid, manifoldMeshToBufferGeometry, type ManifoldModule } from '../../manifold';
import { wallFaceRings, wallFaceThicknessMm, wallInnerRing } from '../../flat/flatEdits/flatEdits.wallFaces';
import type { LoopPoint } from '../../shell/shellEdits';
import type { BaseplateColumn } from '../../../../data/baseplateStack';
import { WALL_DESK_GAP_MM } from '../../../../data/baseplateStack';

/** The wall's outer rings: `top` at the plate, `bottom` at the floor, the same length, vertex `k` of
 * one lofted to vertex `k` of the other. Both CCW. */
export interface SidewallRings {
  top: readonly LoopPoint[];
  bottom: readonly LoopPoint[];
}

/** Where a flat wall with an alignment ledge stands over the floor `bottomZ`: its bottom, the ridge's
 * underside (the baseplate's top), the ridge's top and the chamfer's top, where the lofts start. */
export function flatRidgeHeights(bottomZ: number, baseplateThicknessMm: number): { wallBottomZ: number; baseplateTopZ: number; ridgeTopZ: number; chamferTopZ: number } {
  const baseplateTopZ = bottomZ + baseplateThicknessMm;
  return {
    wallBottomZ: bottomZ + WALL_DESK_GAP_MM,
    baseplateTopZ,
    ridgeTopZ: baseplateTopZ + RIDGE_TALL_MM,
    chamferTopZ: baseplateTopZ + RIDGE_CHAMFER_TOP_MM,
  };
}

/** How far the ridge stands out from the wall's inner face `heightMm` over the baseplate's top, mm: its full
 * reach up its vertical face, then less up the 45-degree chamfer. */
export function flatRidgeReachMm(heightMm: number): number {
  return Math.max(0, Math.min(RIDGE_OUT_MM, RIDGE_CHAMFER_TOP_MM - heightMm));
}

/** A flat wall's inner face at its foot: the bottom outer ring inset by the wall, as the loft builds it. */
export function flatInnerFootRing(bottom: readonly LoopPoint[], wallThicknessMm: number): Vec2[] {
  return wallInnerRing(bottom.map((p) => new THREE.Vector2(p.x, p.y)), wallThicknessMm).map((v) => [v.x, v.y] as Vec2);
}

/**
 * The walls with a keyed relief cut out of the ridge for `column` at each of `centres` (see the file header; under
 * a boss of radius `bossRadiusMm`, the 45-degree cone relief, none given: the plain one), non-indexed with per-face
 * normals as `buildFlatSidewallGeometry` returns them; `geo` itself with nothing to cut. Caller owns the result.
 */
export function keyFlatRidge(
  mf: ManifoldModule,
  geo: THREE.BufferGeometry,
  column: BaseplateColumn,
  centres: readonly { x: number; y: number }[],
  baseplateTopZ: number,
  bossRadiusMm?: number,
): THREE.BufferGeometry {
  const reliefs = columnKeyReliefSolid(mf, column, centres, baseplateTopZ, bossRadiusMm);
  if (!reliefs) return geo;
  const walls = bufferGeometryToManifold(geo, mf);
  const keyed = mf.Manifold.difference(walls, reliefs);
  try {
    const indexed = manifoldMeshToBufferGeometry(keyed.getMesh());
    const out = indexed.index ? indexed.toNonIndexed() : indexed; // already flat, as it is
    if (out !== indexed) indexed.dispose();
    out.computeVertexNormals();
    return out;
  } finally {
    [reliefs, walls, keyed].forEach((m) => m.delete());
  }
}

/**
 * Builds the sidewall skirt of a flat half from its paired outer rings.
 *
 * @param rings The top and bottom outer rings, paired vertex for vertex.
 * @param wallThicknessMm Wall thickness in mm (floored at `WALL_THICKNESS_MIN_MM`).
 * @param bottomZ Baseplate floor datum in mm (the desk plane).
 * @param faceplateBottomZ The plate's underside, where the wall's top sits.
 * @param baseplateThicknessMm The baseplate's thickness: the ridge's underside stands this far over the floor.
 * @returns Sidewall skirt BufferGeometry, non-indexed with per-face normals.
 */
export function buildFlatSidewallGeometry(
  rings: SidewallRings,
  wallThicknessMm: number,
  bottomZ: number,
  faceplateBottomZ: number,
  baseplateThicknessMm: number,
): THREE.BufferGeometry {
  if (rings.top.length < 3 || rings.top.length !== rings.bottom.length) return new THREE.BufferGeometry();

  // The faces' rings are the boss fit's too (`wallFaceRings`): the fit reads the wall as this solid is built.
  const wThk = wallFaceThicknessMm(wallThicknessMm);
  const faces = wallFaceRings(rings.top, rings.bottom, wallThicknessMm);
  const { outerTop: outerContour, innerTop: innerContour, outerBottom: bottomOuterContour, innerBottom: bottomInnerContour } = faces;
  const numTopPts = Math.min(innerContour.length, outerContour.length);
  if (numTopPts < 3) return new THREE.BufferGeometry();

  const topZ = faceplateBottomZ;

  const numBotPts = Math.min(bottomOuterContour.length, bottomInnerContour.length);
  if (numBotPts < 3) return new THREE.BufferGeometry();

  const h = flatRidgeHeights(bottomZ, baseplateThicknessMm);
  const ridgeContour = offsetRingUnfolded(bottomOuterContour, -(wThk + RIDGE_OUT_MM));

  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addVertex = (x: number, y: number, z: number): number => {
    positions.push(x, y, z);
    return vertOffset++;
  };
  const addQuad = (iA: number, iB: number, iC: number, iD: number) => {
    indices.push(iA, iB, iC, iA, iC, iD);
  };
  const ringAt = (contour: THREE.Vector2[], z: number): number[] => {
    const ids: number[] = [];
    for (let j = 0; j < numBotPts; j++) ids.push(addVertex(contour[j].x, contour[j].y, z));
    return ids;
  };
  /** A vertical or sloped band from ring `lo` up to ring `hi`, facing out (true) or into the cavity. */
  const band = (lo: number[], hi: number[], outward: boolean): void => {
    for (let j = 0; j < numBotPts; j++) {
      const jNext = (j + 1) % numBotPts;
      if (outward) addQuad(hi[j], lo[j], lo[jNext], hi[jNext]);
      else addQuad(lo[j], hi[j], hi[jNext], lo[jNext]);
    }
  };
  /** A horizontal annulus from ring `outer` in to ring `inner`, facing down (-Z). */
  const downward = (outer: number[], inner: number[]): void => {
    for (let j = 0; j < numBotPts; j++) {
      const jNext = (j + 1) % numBotPts;
      addQuad(outer[j], inner[j], inner[jNext], outer[jNext]);
    }
  };

  const tiVerts: number[] = [];
  const toVerts: number[] = [];
  for (let i = 0; i < numTopPts; i++) {
    tiVerts.push(addVertex(innerContour[i].x, innerContour[i].y, topZ));
    toVerts.push(addVertex(outerContour[i].x, outerContour[i].y, topZ));
  }

  // 1. Top Seating Rim (+Z normal)
  for (let i = 0; i < numTopPts; i++) {
    const iNext = (i + 1) % numTopPts;
    addQuad(tiVerts[i], toVerts[i], toVerts[iNext], tiVerts[iNext]);
  }

  // The rings the lofts start from: the chamfer's top.
  const loftZ = h.chamferTopZ;
  const outerBottom = ringAt(bottomOuterContour, h.wallBottomZ);
  const innerBottom = ringAt(bottomInnerContour, h.wallBottomZ);
  const innerUnder = ringAt(bottomInnerContour, h.baseplateTopZ);
  const ridgeUnder = ringAt(ridgeContour, h.baseplateTopZ);
  const ridgeTop = ringAt(ridgeContour, h.ridgeTopZ);
  const boVerts = ringAt(bottomOuterContour, h.chamferTopZ);
  const biVerts = ringAt(bottomInnerContour, h.chamferTopZ);
  // 2. The wall's bottom, the full thickness (-Z normal)
  downward(outerBottom, innerBottom);
  // 3. Both faces straight up: the outer face to the chamfer's top, the inner face to the ridge's underside
  band(outerBottom, boVerts, true);
  band(innerBottom, innerUnder, false);
  // 4. The ridge: its underside (-Z, the baseplate's top meets it), its inner face, the 45-degree chamfer
  downward(innerUnder, ridgeUnder);
  band(ridgeUnder, ridgeTop, false);
  band(ridgeTop, biVerts, false);

  const toLoop = outerContour.slice(0, numTopPts).map((p) => ({ x: p.x, y: p.y, z: topZ }));
  const boLoop = bottomOuterContour.slice(0, numBotPts).map((p) => ({ x: p.x, y: p.y, z: loftZ }));
  const tiLoop = innerContour.slice(0, numTopPts).map((p) => ({ x: p.x, y: p.y, z: topZ }));
  const biLoop = bottomInnerContour.slice(0, numBotPts).map((p) => ({ x: p.x, y: p.y, z: loftZ }));

  const addQuadShortestDiagonal = (
    v0: number, v1: number, v2: number, v3: number,
    p0: { x: number; y: number; z: number },
    p1: { x: number; y: number; z: number },
    p2: { x: number; y: number; z: number },
    p3: { x: number; y: number; z: number }
  ) => {
    const dx0 = p0.x - p2.x;
    const dy0 = p0.y - p2.y;
    const dz0 = p0.z - p2.z;
    const d0 = dx0 * dx0 + dy0 * dy0 + dz0 * dz0;

    const dx1 = p1.x - p3.x;
    const dy1 = p1.y - p3.y;
    const dz1 = p1.z - p3.z;
    const d1 = dx1 * dx1 + dy1 * dy1 + dz1 * dz1;

    if (d0 <= d1) {
      indices.push(v0, v1, v2, v0, v2, v3);
    } else {
      indices.push(v0, v1, v3, v1, v2, v3);
    }
  };

  // 5. Outer & Inner Sidewall Ribbons: 1-to-1 quads split on the shorter diagonal
  for (let i = 0; i < numTopPts; i++) {
    const iNext = (i + 1) % numTopPts;
    // Outer wall (facing outward)
    addQuadShortestDiagonal(
      toVerts[i], boVerts[i], boVerts[iNext], toVerts[iNext],
      toLoop[i], boLoop[i], boLoop[iNext], toLoop[iNext]
    );
    // Inner wall (facing inward into cavity)
    addQuadShortestDiagonal(
      tiVerts[i], tiVerts[iNext], biVerts[iNext], biVerts[i],
      tiLoop[i], tiLoop[iNext], biLoop[iNext], biLoop[i]
    );
  }

  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  return geo;
}
