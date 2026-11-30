/**
 * plateCheck.flatBaseplate -- what a flat half stands on, for `plate:check --flat`: the baseplate as the viewport builds
 * it with its feet and legs (`checkBaseplate`), and the tenting wedge under it with the legs read against its ring
 * (`checkTent`); with them the half's inputs (`FlatHalfInputs`) and a topology check's reading (`topologyReading`) the
 * flat check's other lines share.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { standaloneHoleCount, type PlanHoleCut } from '@/components/viewport/holes/holes.cut';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { KeyNode, SwitchType } from '@/types/keyboardTypes';
import { type SocketCriticalPoints3D } from '@/components/viewport/shell/socketSolid';
import { type KeySocketGlb } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.keySockets';
import { type FaceplatePart } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import { type FlatOutline } from '@/components/viewport/flat/flatOutline';
import { type SideEnclosureInput, type SideEnclosureResult } from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.sideBuilder';
import type { ManifoldToplevel } from 'manifold-3d';
import { areaCentroidOf, baseplateFeetOf, bumponPocketOf, buildBaseplateGeometry, computeBaseplateRings, feetIssuesOf, feetNumbersOf, holeDiscsOf, jointHardwareOf, legColumnsOf, type LegColumn } from '@/components/viewport/enclosure';
import {
  TENT_LEG_PLAN_CLEARANCE_MM, TENT_LIP_CLEARANCE_MM, TENT_LIP_HEIGHT_MM, TENT_RING_INNER_MM, TENT_RING_OUTER_MM, buildTentBody, deskTurnOf,
  tentRingFloorMm, turnedBy, type DeskTurn,
} from '@/components/viewport/enclosure/tentBody';
import { buildDrilledBaseplateManifold } from '@/components/viewport/manifold';
import { bufferGeometryToManifold } from '@/components/viewport/manifold/manifoldBufferGeometry';
import { checkTopology, type TopologyCheckResult } from '@/components/viewport/shell/shellChecks';
import { toPolygons } from '@/components/viewport/shell/outline2d';

export type StoreState = ReturnType<typeof useKeyboardStore.getState>;

/** What a half is built from before the screws: its nodes and sockets, the derived outline, and the walls' input less the
 * outline (`useEnclosureGeometries.hook.ts`). */
export interface FlatHalfInputs {
  side: 'left' | 'right';
  nodes: KeyNode[];
  /** The board's keys' sockets, then the encoders', then the parts' set in the faceplate (`ownGlbs` holds the last two's
   * asset bytes). */
  sockets: SocketCriticalPoints3D[];
  ownGlbs: ReadonlyMap<string, KeySocketGlb>;
  /** The parts set in the faceplate, as resolved. */
  faceplate: FaceplatePart[];
  outline: FlatOutline;
  halfInput: SideEnclosureInput;
  socketMountZ: number;
  plateTopZMm: number;
  rimThicknessMm: number;
  /** The floor's drop under the keep-out boxes of the keys that take their own socket and of the faceplate parts, mm. */
  encoderDropMm: number;
  pcbHoles: { x: number; y: number }[];
  pcbColumnTopZ: number | null;
  socketUrl: string;
  socketVariant: string;
  switchType: SwitchType;
  /** The stack the floors read: the slab, the wall's height floor, the under-PCB floor and the clearance built. */
  stackLine: string;
}

/** The lowest z of a drilled baseplate: its legs' bottom faces where it has legs. */
function lowestDrilledZ(geometry: import('three').BufferGeometry): number {
  geometry.computeBoundingBox();
  return geometry.boundingBox ? geometry.boundingBox.min.z : NaN;
}

/** The half's baseplate as the viewport builds it (`useEnclosureGeometries.baseplate.ts`): the raw slab on the walls' bottom
 * loop with the half's feet, drilled with the half's screws (or magnets) and the PCB's holes. One line: PASS when the
 * slab is closed and the drill lands as one body with a through hole at each fastener, then each foot where it stands;
 * a build or a drill that throws is the line's FAIL with its message. */
export function checkBaseplate(
  mf: ManifoldToplevel, s: StoreState, half: FlatHalfInputs, enclosure: SideEnclosureResult, label: string, holes: readonly PlanHoleCut[] = [],
): { line: string; pass: boolean; hanging: Array<[number, number, number]>; floorMm: number; legs: LegColumn[]; floorZ: number } {
  const { halfInput } = half;
  const footprint = enclosure.bottomOuterContour.length >= 3 ? enclosure.bottomOuterContour : undefined;
  const floorZ = enclosure.floorDatumZ ?? halfInput.floorDatumZ;
  if (!footprint) return { line: `${label} baseplate: FAIL  the walls publish no bottom loop`, pass: false, hanging: [], floorMm: tentRingFloorMm(s.wedgeFloorMm, null), legs: [], floorZ };
  const thicknessMm = s.baseplateThicknessMm;
  const screwSize = s.baseplateScrewSize;
  const headStyle = s.baseplateScrewHeadStyle;
  const magnetJoint = halfInput.magnetJoint ?? null;
  const pcbHoles = half.pcbColumnTopZ !== null && halfInput.pcbMountDestination !== 'faceplate' ? half.pcbHoles : [];
  const fasteners = [
    ...enclosure.fasteners.map((f) => ({ ...f, style: magnetJoint ? 'magnet' : f.style })),
    ...pcbHoles.map((h) => ({ ...h, style: 'screw' })),
  ];
  // The feet, as the viewport builds them (`useEnclosureGeometries.baseplate.ts`): the left half's placed feet and
  // mount leg's place, the half's centre.
  const numbers = feetNumbersOf(s, jointHardwareOf(screwSize, headStyle, magnetJoint), thicknessMm, s.insertBoreToleranceMm);
  const rings = computeBaseplateRings({ footprintPolygon: footprint, plateThicknessMm: thicknessMm, wallThicknessMm: s.wallThicknessMm });
  if (!rings) return { line: `${label} baseplate: FAIL  the bottom loop has under three distinct points`, pass: false, hanging: [], floorMm: tentRingFloorMm(s.wedgeFloorMm, null), legs: [], floorZ };
  const centre = areaCentroidOf(rings.slab);
  const { side } = half;
  const feet = baseplateFeetOf({
    settings: s, numbers, screws: enclosure.fasteners,
    placed: side === 'right' ? s.placedFeetRight : s.placedFeetLeft, mountAt: side === 'right' ? s.mountLegAtRight : s.mountLegAtLeft, centre,
  });
  const issues = feetIssuesOf({ feet, numbers, outline: rings.slab, holes: holeDiscsOf(fasteners, screwSize, headStyle, magnetJoint) });
  const raw = buildBaseplateGeometry({
    footprintPolygon: footprint, baseplateThicknessMm: thicknessMm, bottomZ: floorZ, wallThicknessMm: s.wallThicknessMm,
    hasTripodMount: s.hasTripodMount, feet, bumponDiameterMm: s.bumponDiameterMm,
  });
  // What hangs under the wall's foot, as points in the half's frame: the bumpons, and the drilled baseplate's legs
  // below; the tent line turns them to see where they meet the wedge's desk.
  const hanging: Array<[number, number, number]> = [];
  const hangFrom = (g: import('three').BufferGeometry | undefined): void => {
    const position = g?.getAttribute('position');
    if (position) for (let i = 0; i < position.count; i++) hanging.push([position.getX(i), position.getY(i), position.getZ(i)]);
  };
  hangFrom(raw.rubberFeetGeometry);
  // The wedge's floor: the card's number raised to clear the tallest leg.
  const outcome = { hanging, floorMm: tentRingFloorMm(s.wedgeFloorMm, feet), legs: legColumnsOf(feet, numbers.legWidthMm), floorZ };
  try {
    const drilled = buildDrilledBaseplateManifold(raw.baseplateGeometry, mf, {
      fasteners, screwSize, headStyle,
      baseplateThicknessMm: thicknessMm, zDeskBottom: floorZ, zDeskTop: floorZ + thicknessMm, magnetJoint, bumpons: feet,
      legWidthMm: numbers.legWidthMm, bumponDiameterMm: s.bumponDiameterMm, bumponDepthMm: s.bumponDepthMm, holes,
    });
    hangFrom(drilled);
    try {
      const solid = bufferGeometryToManifold(drilled, mf);
      try {
        const holeGenus = standaloneHoleCount(holes.map((h) => h.loop), rings.slab, []);
        const topology = checkTopology(mf, solid, fasteners.length + holeGenus);
        return { line: `${label} baseplate: ${topology.pass ? 'PASS' : 'FAIL'}  ${topologyReading(topology)}, holes ${fasteners.length}${holes.length ? `, the Cutter's ${holes.length} (${holeGenus} through)` : ''}, feet ${feet.length}${feet.length > 0 ? ` (${feet.map((f) => f.at).join(', ')}) at ${feet.map((f) => `(${f.x.toFixed(2)}, ${f.y.toFixed(2)})`).join(' ')}` : ''}${feet.some((f) => f.legHeightMm > 0) ? `, legs ${numbers.legHeightMm.toFixed(2)} x ${numbers.legWidthMm.toFixed(1)} mm (floors ${numbers.legHeightFloorMm.toFixed(2)} x ${numbers.legWidthFloorMm.toFixed(1)}), lowest ${lowestDrilledZ(drilled).toFixed(2)}` : ''}${issues.length > 0 ? `; feet out of place: ${issues.join('; ')}` : ''}`, pass: topology.pass, ...outcome };
      } finally {
        solid.delete();
      }
    } finally {
      drilled.dispose();
    }
  } catch (err) {
    return { line: `${label} baseplate: FAIL  ${err instanceof Error ? err.message : String(err)}`, pass: false, ...outcome };
  } finally {
    raw.baseplateGeometry.dispose();
  }
}

/** How much of the legs' columns lies in the wedge `solid` (desk frame): each leg's disc at its drawn radius, from its
 * bottom to the baseplate's underside `floorZ`, turned with the half by the desk turn `turn`. The legs that meet the
 * wedge and their shared volume, mm3. */
function legOverlapOf(
  mf: ManifoldToplevel, solid: InstanceType<ManifoldToplevel['Manifold']>, legs: readonly LegColumn[], floorZ: number, turn: DeskTurn,
): { overlapping: number; volumeMm3: number } {
  let overlapping = 0, volumeMm3 = 0;
  for (const leg of legs) {
    const column = mf.Manifold.cylinder(leg.heightMm, leg.radiusMm, leg.radiusMm, 96).translate([leg.x, leg.y, floorZ - leg.heightMm]);
    const turned = column.warp((v) => {
      [v[0], v[1], v[2]] = turnedBy(turn, [v[0], v[1], v[2]]);
    });
    const shared = turned.intersect(solid);
    const volume = shared.getProperties().volume;
    if (volume > 1e-3) overlapping++;
    volumeMm3 += volume;
    [column, turned, shared].forEach((made) => made.delete());
  }
  return { overlapping, volumeMm3 };
}

/** Each pad of the wedge `solid` (desk centres, `diameterMm` across) read against the ring: how far its circle stands
 * inside the ring's outer face (the outline of the body's slice just over its bottom; 0 on it, negative outside), how far its rim's bottom
 * stands over the body's bottom, and how far its highest point clear of the lip stands over the turned plane the case
 * stands on (0 on it, positive above), mm. */
function padReadingsOf(
  mf: ManifoldToplevel, solid: InstanceType<ManifoldToplevel['Manifold']>,
  pads: { diameterMm: number; centres: ReadonlyArray<[number, number]> }, footZ: number, turn: DeskTurn, pocketRadiusMm: number,
): Array<{ insideMm: number; bottomMm: number; topMm: number }> {
  const r = pads.diameterMm / 2;
  // The turned plane on the desk: its normal is the turn's third column, at `footZ` from the origin.
  const planeZ = (x: number, y: number): number => (footZ - turn[0][2] * x - turn[1][2] * y) / turn[2][2];
  const box = solid.boundingBox();
  const tall = box.max[2] - box.min[2] + 2;
  const shadow = solid.slice(box.min[2] + 0.1);
  const spanOf = (c: ReadonlyArray<readonly [number, number]>): number => Math.max(...c.map((q) => q[0])) - Math.min(...c.map((q) => q[0]));
  const outerContour = toPolygons(shadow).reduce((a, b) => (spanOf(b) > spanOf(a) ? b : a));
  const outerFace = new mf.CrossSection([outerContour], 'Positive');
  const clearOfLip = outerFace.offset(-(TENT_RING_OUTER_MM + 0.5), 'Round');
  const readings = pads.centres.map(([cx, cy]) => {
    let nearest = Infinity;
    for (let i = 0; i < outerContour.length; i++) {
      const [x0, y0] = outerContour[i];
      const [x1, y1] = outerContour[(i + 1) % outerContour.length];
      const dx = x1 - x0, dy = y1 - y0;
      const t = Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / (dx * dx + dy * dy || 1)));
      nearest = Math.min(nearest, Math.hypot(cx - (x0 + t * dx), cy - (y0 + t * dy)));
    }
    const disc = mf.CrossSection.circle(r * 0.98, 96).translate([cx, cy]);
    const rim = disc.subtract(mf.CrossSection.circle(pocketRadiusMm + 0.05, 96).translate([cx, cy]));
    const inner = disc.intersect(clearOfLip);
    const column = (plan: InstanceType<ManifoldToplevel['CrossSection']>): InstanceType<ManifoldToplevel['Manifold']> =>
      plan.extrude(tall).translate([0, 0, box.min[2] - 1]);
    const rimColumn = column(rim), innerColumn = column(inner);
    const rimPiece = solid.intersect(rimColumn), innerPiece = solid.intersect(innerColumn);
    const mesh = innerPiece.getMesh();
    let topMm = -Infinity;
    for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp) {
      topMm = Math.max(topMm, mesh.vertProperties[i + 2] - planeZ(mesh.vertProperties[i], mesh.vertProperties[i + 1]));
    }
    const bottomMm = rimPiece.boundingBox().min[2] - box.min[2];
    [disc, rim, inner, rimColumn, innerColumn, rimPiece, innerPiece].forEach((made) => made.delete());
    return { insideMm: nearest - r, bottomMm, topMm };
  });
  [shadow, outerFace, clearOfLip].forEach((made) => made.delete());
  return readings;
}

/** `--tent <deg>`, `--tilt <deg>`: the tenting wedge the half stands on (`enclosure/tentBody`), a ring under the walls'
 * bottom loop with a lip round it, built from the loop, the wall's foot (the walls' lowest point), the two angles and the
 * ring's floor (the card's, raised to clear the tallest leg). One line: PASS when
 * the wedge is one closed solid with a genus of its openings (the open middle), with its bands, its volume and its lowest z, how far the lowest of what hangs
 * under the wall's foot (bumpons, legs) stands over the wedge's desk once turned (negative: through it), and the legs
 * against the ring: how many there are, how many the ring is cut round, how many of their columns the wedge still
 * shares a volume with, and that volume; then the ring's pads, their size, the ring's length and the bump-on cut, and
 * each pad against the ring (`padReadingsOf`). The
 * case's own lines above it are the same at any angle, neither angle being an input of any stage of the half. */
export function checkTent(
  mf: ManifoldToplevel, side: 'left' | 'right', enclosure: SideEnclosureResult,
  under: { hanging: ReadonlyArray<[number, number, number]>; floorMm: number; legs: readonly LegColumn[]; floorZ: number },
  angles: { tentDeg: number; tiltDeg: number }, label: string,
): { line: string; pass: boolean } {
  const { tentDeg, tiltDeg } = angles;
  const { hanging, floorMm, legs, floorZ } = under;
  const bumponPocket = bumponPocketOf(useKeyboardStore.getState());
  const footprint = enclosure.bottomOuterContour;
  const walls = enclosure.sidewallGeometry;
  walls.computeBoundingBox();
  const footZ = walls.boundingBox && walls.getAttribute('position')?.count ? walls.boundingBox.min.z : null;
  if (footprint.length < 3 || footZ === null) return { line: `${label} tent: FAIL  the case publishes no bottom loop or no walls`, pass: false };
  try {
    const { solid, openings, legCuts, pads } = buildTentBody({ footprint, bottomZ: footZ, tentDeg, tiltDeg, floorMm, legs, bumponPocket, side }, mf);
    try {
      const topology = checkTopology(mf, solid, openings);
      const box = solid.boundingBox();
      const turn = deskTurnOf(side, tentDeg, tiltDeg);
      const hangsZ = Math.min(...hanging.map((p) => turnedBy(turn, p)[2]));
      const overlap = legOverlapOf(mf, solid, legs, floorZ, turn);
      const padReadings = padReadingsOf(mf, solid, pads, footZ, turn, bumponPocket.radiusMm);
      return {
        line: `${label} tent: ${topology.pass ? 'PASS' : 'FAIL'}  ${topologyReading(topology)}, tent ${tentDeg} deg, tilt ${tiltDeg} deg, wall's foot z ${footZ.toFixed(2)}, `
          + `ring [-${TENT_RING_INNER_MM}, +${TENT_RING_OUTER_MM}] mm, floor ${floorMm.toFixed(2)} mm, lip [+${TENT_LIP_CLEARANCE_MM}, +${TENT_RING_OUTER_MM}] mm x ${TENT_LIP_HEIGHT_MM} mm tall, `
          + `body z ${box.min[2].toFixed(2)} to ${box.max[2].toFixed(2)}, volume ${topology.volumeMm3.toFixed(1)} mm3`
          + (Number.isFinite(hangsZ) ? `, lowest hanging ${(hangsZ - box.min[2]).toFixed(2)} mm over the desk` : '')
          + `, legs ${legs.length}: ${legCuts} cut from the ring by ${TENT_LEG_PLAN_CLEARANCE_MM} mm, ${overlap.overlapping} overlap the wedge (${overlap.volumeMm3.toFixed(2)} mm3 shared)`
          + `, pads ${pads.count} x ${pads.diameterMm.toFixed(1)} mm across, `
          + `cut ${(2 * bumponPocket.radiusMm).toFixed(1)} mm wide x ${bumponPocket.depthMm.toFixed(1)} mm deep; each pad (inside the outer face, bottom over the ring's, top over the plane): `
          + padReadings.map((p) => `${p.insideMm.toFixed(2)} / ${p.bottomMm.toFixed(2)} / ${p.topMm.toFixed(2)}`).join(', '),
        pass: topology.pass,
      };
    } finally {
      solid.delete();
    }
  } catch (err) {
    return { line: `${label} tent: FAIL  ${err instanceof Error ? err.message : String(err)}`, pass: false };
  }
}

export function topologyReading(t: TopologyCheckResult): string {
  return `components ${t.components}, genus ${t.genus} / ${t.expectedGenus}`;
}
