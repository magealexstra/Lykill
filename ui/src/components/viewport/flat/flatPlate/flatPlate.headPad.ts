/**
 * flatPlate.headPad.ts -- the pad the flat plate grows under a case screw where it is too thin to hold the head.
 *
 * The rule, from the screw's head recess (`shell/shellHeadRecess`) and the plate's two thicknesses, the socket zone
 * and the edge (the rim, `flatPlate.rim.ts`):
 *   - the floor the head bears on, under the recess's bottom, is `FASTENER_PLASTIC_MM` or the zone's own where that
 *     is more (MX `mx`, M2 counterbored: 4.70 - 2.20 = 2.50, with a PCB as without);
 *   - where the plate's edge holds the recess and that floor, nothing grows; an edge thicker than the two deepens
 *     the recess by the rest, so the head keeps its seat over the wall top (the rim's rule);
 *   - where it does not, the plate grows on its underside by the shortfall (`padDropMm`) in a round pad about the
 *     screw's axis, `FASTENER_PLASTIC_MM` of plate round the recess's mouth (`padRadiusMm`). Choc V1, 2.20, M2
 *     counterbored (a 2.20 recess): a pad 1.20 mm high, 3.40 mm in radius.
 * The pad is the plate's own section under its disc (never outside the outline, never in a socket's hole), with
 * straight sides down from the underside. The wall under it takes the pad's pocket (`cutHeadPadPockets`), and the
 * faceplate boss opens that much lower, under the pad's underside by the boss's box (`resolveHalfScrewFrame`); the
 * height floor counts it (`wallHeightMinFor`). Hidden screws cut no recess and grow no pad.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import {
  DEFAULT_SCREW_HEAD_STYLE,
  resolveScrewHardware,
  type ScrewHeadStyle,
  type StandoffScrewSize,
} from '@/data/hardwareCatalog';
import { socketPlateHeightMmOf } from '@/data/switchGeometry';
import type { SwitchType } from '@/types/keyboardTypes';
import { manifoldMeshToBufferGeometry } from '../../manifold/manifoldToThree';
import { bufferGeometryToManifold, vertexCountOf } from '../../manifold/manifoldBufferGeometry';
import { DEFAULT_ROUND_SEGMENTS, disposeAll } from '../../shell/outline2d';
import { headRecessProfile, type HeadRecessProfile } from '../../shell/shellHeadRecess';
import { resolveFlatPlateRimMm } from './flatPlate.rim';
import { FASTENER_PLASTIC_MM } from '../../../../data/baseplateStack';

/** The pad's slip in its pocket in the wall, a side, mm. */
const HEAD_PAD_POCKET_SLIP_MM = 0.15;

/** How far a pad reaches up into the socket zone's slab over its underside, mm: a solid overlap for the union. */
const PAD_INTO_SLAB_MM = 0.5;

/** How far a pocket's cutter stands over the wall top, mm, so no cutter face lies on it. */
const POCKET_OVER_WALL_MM = 1;

/** A shortfall under this is none, mm. */
const PAD_EPS_MM = 1e-6;

/** A head's seat in the plate: the floor under the recess, how much the recess deepens in a thicker edge, and the
 * pad (none: `padDropMm` 0). */
export interface FlatPlateHeadSeat {
  floorMm: number;
  deepenMm: number;
  /** How far the pad stands under the plate's underside at the screw, mm. */
  padDropMm: number;
  padRadiusMm: number;
}

/** The pad as the walls read it: its height under the wall top and its radius. */
export interface FaceplateHeadPad {
  dropMm: number;
  radiusMm: number;
}

/** The rule (see the file header): `zoneMm` the socket zone's depth, `rimMm` the plate's thickness at the screw. */
export function flatPlateHeadSeat(
  recess: Pick<HeadRecessProfile, 'depthMm' | 'mouthRadiusMm'>,
  zoneMm: number,
  rimMm: number,
): FlatPlateHeadSeat {
  const padRadiusMm = recess.mouthRadiusMm + FASTENER_PLASTIC_MM;
  const zoneFloorMm = zoneMm - recess.depthMm;
  // The zone holds the floor: the zone's own seat.
  if (zoneFloorMm >= FASTENER_PLASTIC_MM - PAD_EPS_MM) {
    return { floorMm: zoneFloorMm, deepenMm: Math.max(0, rimMm - zoneMm), padDropMm: 0, padRadiusMm };
  }
  const shortMm = recess.depthMm + FASTENER_PLASTIC_MM - rimMm;
  return {
    floorMm: FASTENER_PLASTIC_MM,
    deepenMm: shortMm < 0 ? -shortMm : 0,
    padDropMm: shortMm > PAD_EPS_MM ? shortMm : 0,
    padRadiusMm,
  };
}

/** The pad of a faceplate screw on a plate `zoneMm` deep in its sockets and `rimMm` at its edge; `null` where the
 * plate holds the head, and with hidden screws. */
export function faceplateHeadPadOf(input: {
  screwSize: StandoffScrewSize | undefined;
  headStyle: ScrewHeadStyle | undefined;
  zoneMm: number;
  rimMm: number;
  hidden?: boolean;
}): FaceplateHeadPad | null {
  if (input.hidden) return null;
  const recess = headRecessProfile(resolveScrewHardware(input.screwSize ?? 'M2'), input.headStyle ?? DEFAULT_SCREW_HEAD_STYLE);
  const seat = flatPlateHeadSeat(recess, input.zoneMm, input.rimMm);
  return seat.padDropMm > 0 ? { dropMm: seat.padDropMm, radiusMm: seat.padRadiusMm } : null;
}

/** What a board's pad is read from; the field names are the store's. */
export interface FaceplateHeadPadSizing {
  faceplateScrewSize?: StandoffScrewSize;
  faceplateScrewHeadStyle?: ScrewHeadStyle;
  socketVariant?: string | null;
  switchType: SwitchType;
  useStandardPcb?: boolean;
  rimThicknessMm?: number | null;
  hiddenFaceplateScrews?: boolean;
}

/** The pad for a store state (`faceplateHeadPadOf` on its plate's zone and edge). */
export function faceplateHeadPadFor(sizing: FaceplateHeadPadSizing): FaceplateHeadPad | null {
  const hasPcb = Boolean(sizing.useStandardPcb);
  const plateHeightMm = socketPlateHeightMmOf(sizing.socketVariant, sizing.switchType);
  return faceplateHeadPadOf({
    screwSize: sizing.faceplateScrewSize,
    headStyle: sizing.faceplateScrewHeadStyle,
    zoneMm: plateHeightMm,
    rimMm: resolveFlatPlateRimMm({ plateHeightMm, hasPcb, storedRimMm: sizing.rimThicknessMm }),
    hidden: sizing.hiddenFaceplateScrews === true,
  });
}

/**
 * The plate `body` with a pad under each of `holes`: the plate's `section` under a disc of `seat.padRadiusMm`, from
 * `seat.padDropMm` under the underside at the screws (`undersideZ`) up into the zone's slab (its underside `zoneZ`).
 * Returns a new solid; the caller still owns `body` and `section`.
 */
export function addFlatPlateHeadPads(
  mf: ManifoldToplevel,
  body: Manifold,
  section: CrossSection,
  holes: readonly { x: number; y: number }[],
  seat: FlatPlateHeadSeat,
  undersideZ: number,
  zoneZ: number,
): Manifold {
  if (holes.length === 0 || !(seat.padDropMm > 0)) return body.translate(0, 0, 0);
  const bottomZ = undersideZ - seat.padDropMm;
  const disc = mf.CrossSection.circle(seat.padRadiusMm, DEFAULT_ROUND_SEGMENTS);
  const discs = holes.map((h) => disc.translate([h.x, h.y]));
  const joined = mf.CrossSection.union(discs);
  const plan = section.intersect(joined);
  const prism = plan.extrude(zoneZ + PAD_INTO_SLAB_MM - bottomZ);
  const pads = prism.translate(0, 0, bottomZ);
  const solid = mf.Manifold.union([body, pads]);
  disposeAll(disc, joined, plan, prism, pads, ...discs);
  return solid;
}

/**
 * The walls `geometry` with each pad's pocket cut from the wall top `wallTopZ` down `pad.dropMm` at `centres`: the
 * pad's disc and `HEAD_PAD_POCKET_SLIP_MM` a side, its flats standing at that radius. Flat-shaded and non-indexed, as
 * the side builder's parts are; `geometry` itself is left as it is (the caller disposes it), and comes back unchanged
 * with no centres or an empty geometry.
 */
export function cutHeadPadPockets(
  mf: ManifoldToplevel,
  geometry: THREE.BufferGeometry,
  centres: readonly { x: number; y: number }[],
  pad: FaceplateHeadPad,
  wallTopZ: number,
): THREE.BufferGeometry {
  if (centres.length === 0 || vertexCountOf(geometry) === 0) return geometry;
  const handles: Manifold[] = [];
  try {
    const part = bufferGeometryToManifold(geometry, mf);
    handles.push(part);
    const radius = (pad.radiusMm + HEAD_PAD_POCKET_SLIP_MM) / Math.cos(Math.PI / DEFAULT_ROUND_SEGMENTS);
    const bare = mf.Manifold.cylinder(pad.dropMm + POCKET_OVER_WALL_MM, radius, radius, DEFAULT_ROUND_SEGMENTS);
    handles.push(bare);
    const pockets = centres.map((c) => bare.translate([c.x, c.y, wallTopZ - pad.dropMm]));
    handles.push(...pockets);
    const all = mf.Manifold.union(pockets);
    handles.push(all);
    const cut = mf.Manifold.difference(part, all);
    handles.push(cut);
    const indexed = manifoldMeshToBufferGeometry(cut.getMesh());
    const flat = indexed.index ? indexed.toNonIndexed() : indexed;
    if (flat !== indexed) indexed.dispose();
    flat.computeVertexNormals();
    return flat;
  } finally {
    handles.forEach((m) => m.delete());
  }
}
