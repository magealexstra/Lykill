/**
 * baseplateGenerator.ts -- the removable baseplate's solid and the numbers around it, both engines' (the
 * sculpted baseplate builds on it, `sculpted/sculptedBaseplate`).
 *
 * From the footprint (the walls' bottom outer ring, or the sculpted ridge's face): the plan rings
 * (`computeBaseplateRings`), then one watertight slab -- the alignment ledge's full-thickness slab out to the
 * wall's inner face under the ridge -- with its bottom bevel, and on the welled baseplate the top chamfer that
 * mirrors its ridge's wedge (`buildBaseplateGeometry`). The ridge's numbers
 * live here (both engines' walls read them), and so do the screw and magnet axis rules (the head rule, the
 * magnet ring). The hardware columns a screw or magnet stands on over the slab's top are `data/baseplateStack.ts`'s; the
 * keyed relief they cut in the flat engine's ridge and the wall boss's seat on them are `baseplateGenerator.columns.ts`'s. The columns are
 * unioned on and the screw holes, head recesses and pockets drilled afterwards
 * (`manifold/manifoldBaseplate.ts`); the feet's display cones and the tripod boss come back as separate
 * geometries (`baseplateAccessories.ts`, where the feet are placed at the screws).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type {
  BaseplateOptions,
  BaseplateGeometryResult,
} from './types';
import { ensureCCW, offsetRingUnfolded } from './baseplatePolygonUtils';
import { areaCentroidOf } from './baseplateGenerator.legs';
import {
  buildRubberFeetGeometry,
  buildTripodBossGeometry,
} from './baseplateAccessories';
import {
  MAGNET_SIDE_RING_MM,
  resolveBumponCut,
  type ScrewHardwareSpec,
} from '@/data/hardwareCatalog';
import type { ScrewHeadStyle } from '@/types/keyboardTypes.fastenerMode';
import { BASEPLATE_EDGE_SLIP_MM } from '../../../data/baseplateStack';

/** The generator's options: the shared `BaseplateOptions` and these. The floor (`bottomZ`) is the caller's, from
 * the case's floor datum (`resolveCaseFloorDatumZ`, or 0 on the sculpted ridge). */
export interface ExtendedBaseplateOptions extends BaseplateOptions {
  bottomZ: number;
  /** The ring the baseplate is built in: the walls' bottom outer ring, or the sculpted ridge's face. */
  footprintPolygon: readonly { x: number; y: number }[];
  /** Where the slab's edge stands, as an inset from the footprint (negative: outward), when the footprint is not
   * the walls' bottom outer ring (the sculpted baseplate builds on the wall's inner face, `sculpted/sculptedBaseplate`). */
  ledgeInsets?: BaseplateLedgeInsets;
  bottomBevelMm?: number; // default 0.8
  /** The 45-degree cut on the slab's top outer edge, this wide and deep, mm: the welled baseplate's mirror of its
   * ridge's wedge (`sculpted/sculptedBaseplate`). Absent: a square top edge (the flat engine's). */
  topChamferMm?: number;
}

/**
 * The ridge: the wall's inner face runs straight down to the wall's bottom, and a ridge stands this far
 * out from it into the cavity, `RIDGE_TALL_MM` tall over the baseplate's top, with a 45-degree chamfer from its inner
 * top edge back up to the wall. Its underside bears on the baseplate, whose edge stands at the wall's inner face less
 * the slip, so the load goes wall, ridge, baseplate, feet, desk. The flat engine's underside is flat, at the
 * baseplate's top (`useEnclosureGeometries.sidewallLoft.ts`: its baseplate may be a cut sheet). The welled engine's
 * is sloped, the wedge: from the wall's inner face this far under the baseplate's top up and in at 45 degrees to the
 * ridge's face at the baseplate's top, and its baseplate's top outer edge takes the mirror cut, its face on the
 * wedge's plane, the slip on the vertical edge alone (`sculptedWalls.ridge.ts`, `sculpted/sculptedBaseplate`), so the
 * welled half prints floor-down with no face under the baseplate's top facing down shallower than 45 degrees, and a
 * bolted baseplate seats as modelled. The welled baseplate stands no column through its ridge. The ridge is added
 * inside the wall line; it never thins the wall. Both engines' walls and baseplates read these.
 */
export const RIDGE_OUT_MM = 2.0;
/** The ridge's vertical inner face, from its underside to where the chamfer starts, mm. */
export const RIDGE_TALL_MM = 2.0;
/** Where the ridge's 45-degree chamfer meets the wall, over the baseplate's top, mm: the chamfer rises as
 * far as it runs back. Below it both faces of the wall stand vertical. */
export const RIDGE_CHAMFER_TOP_MM = RIDGE_TALL_MM + RIDGE_OUT_MM;
/** The height a flat wall's draft spreads over, mm: the wall top to the ridge chamfer's top, where the loft ends (below
 * it both faces stand vertical), `wallTopOverBaseplateTopMm` being the wall top over the baseplate's top. The one drop
 * the loft's bottom ring, the bosses' inset and the plan seat read, so the wall leans at the slider's angle. */
export const flatDraftDropMm = (wallTopOverBaseplateTopMm: number): number => Math.max(0, wallTopOverBaseplateTopMm - RIDGE_CHAMFER_TOP_MM);
/**
 * The head rule: a baseplate screw's head is placed on the baseplate's
 * face with at least this much between the head's edge and the baseplate's edge; that fixes the axis of the
 * column and of the wall boss over it, where every boss starts (both engines). A boss then only slides inward
 * or along the wall, never out past it.
 */
const HEAD_TO_BASEPLATE_EDGE_MM = 2.0;

/** The screw head's diameter on the baseplate's face: the socket head counterbored, the countersink's rim. */
export function screwHeadDiameterMm(spec: Pick<ScrewHardwareSpec, 'socketHeadDiameterMm' | 'countersunkDiameter'>, style: ScrewHeadStyle): number {
  return style === 'countersunk' ? spec.countersunkDiameter : spec.socketHeadDiameterMm;
}

/** The head rule's axis in from the wall's inner face, mm: the slip to the baseplate's edge, the head rule
 * and the head's radius (M2 socket head: 0.21 + 2 + 1.9 = 4.11 sculpted, 4.05 flat). */
export const headRuleAxisMm = (headDiameterMm: number, slipMm: number): number =>
  slipMm + HEAD_TO_BASEPLATE_EDGE_MM + headDiameterMm / 2;

/** The magnet joint's axis in from the wall's inner face, mm: the slip to the baseplate's
 * edge, the side ring and the seat's radius, so the pocket keeps its ring to the baseplate's edge as the boss
 * keeps it round the seat (3x2 at the default clearance, flat: 0.15 + 1.2 + 1.575 = 2.925). The magnet's
 * counterpart of the head rule (`headRuleAxisMm`); a boss then only slides inward or along the wall. */
export const magnetRingAxisMm = (seatRadiusMm: number, slipMm: number): number =>
  slipMm + MAGNET_SIDE_RING_MM + seatRadiusMm;

/** The bottom bevel a baseplate is built with where none is asked for, mm. */
const DEFAULT_BOTTOM_BEVEL_MM = 0.8;

/** The bottom bevel of a baseplate `thicknessMm` thick: the asked-for bevel, never more than 0.4 of the
 * thickness. The screw placement reads it: a recess keeps its ring to the bevel's edge too. */
const baseplateBottomBevelMm = (thicknessMm: number, requestedMm: number = DEFAULT_BOTTOM_BEVEL_MM): number =>
  Math.min(requestedMm, thicknessMm * 0.4);

/** An alignment-ledge baseplate's slab edge as an inset from its footprint, mm (negative: outward). */
export interface BaseplateLedgeInsets {
  slabEdgeMm: number;
}

/** The plan rings a baseplate is built from (`computeBaseplateRings`). */
export interface BaseplateRings {
  /** The footprint (the walls' bottom outer ring), deduped and CCW. */
  outer: THREE.Vector2[];
  /** The slab's outer edge: the wall's inner face less the slip, under the ridge. */
  slab: THREE.Vector2[];
  /** The bottom face's edge: the slab's edge less the bevel. */
  bottomFace: THREE.Vector2[];
  bottomBevelMm: number;
}

/**
 * The baseplate's plan rings from its footprint (the walls' bottom outer ring): the one computation
 * `buildBaseplateGeometry` builds from and the screw placement reads. `null` under three
 * points.
 */
export function computeBaseplateRings(input: {
  footprintPolygon: ExtendedBaseplateOptions['footprintPolygon'];
  plateThicknessMm: number;
  wallThicknessMm: number;
  bottomBevelMm?: number;
  /** The slab's edge from another footprint than the walls' bottom outer ring. */
  ledgeInsets?: BaseplateLedgeInsets;
}): BaseplateRings | null {
  const { plateThicknessMm: plateThickness, wallThicknessMm: wallThickness } = input;
  // The footprint is the flat walls' own bottom outer ring (`enclosure.bottomOuterContour`),
  // and the wall's inner face the baseplate drops inside is inset from exactly that ring in the
  // wall loft. So it is taken as it is: only coincident consecutive points go, and the winding is made CCW.
  // `cleanPolygon2D` is not used here: its 0.5 mm dedupe and its collinear pass (any bend under about 1.1 degrees,
  // judged against the original neighbours) turn runs of gentle curve into chords, and at a concave stretch a chord
  // stands outside the ring, inside the wall.
  const raw = input.footprintPolygon.map((p) => new THREE.Vector2(p.x, p.y));
  const deduped = raw.filter((p, i) => p.distanceTo(raw[(i + 1) % raw.length]) > 1e-6);
  if (deduped.length < 3) return null;
  const outer = ensureCCW(deduped);

  // The baseplate's insets are the walls' own (`offsetRingUnfolded`): a per-vertex
  // offset with its swallowtails removed, same vertex count and order as the input (the perimeter
  // quads pair these contours by index). The wall's inner face is inset the same way in the wall loft
  // (`useEnclosureGeometries.sidewallLoft.ts`), so the two follow each other exactly, a narrow bottom-loop
  // push included. The slab's edge is the inner face less the slip.
  const insets: BaseplateLedgeInsets = input.ledgeInsets ?? { slabEdgeMm: wallThickness + BASEPLATE_EDGE_SLIP_MM };
  const slab = offsetRingUnfolded(outer, -insets.slabEdgeMm);
  const bottomBevelMm = baseplateBottomBevelMm(plateThickness, input.bottomBevelMm);
  const bottomFace = bottomBevelMm > 0.05 ? offsetRingUnfolded(slab, -bottomBevelMm) : slab;
  return { outer, slab, bottomFace, bottomBevelMm };
}

/** Where the tripod boss stands: the area centroid of the baseplate's footprint (`BaseplateRings.outer`), so it follows
 * the shape and not how densely the edge is split. */
function baseplateTripodCentre(outer: readonly { x: number; y: number }[]): THREE.Vector2 {
  const c = areaCentroidOf(outer);
  return new THREE.Vector2(c.x, c.y);
}

/** A cap of the slab: `ring` triangulated (`THREE.ShapeGeometry`) at height `z`, its triangles appended to
 * `indices` facing up, or down with `down`. Its vertices are its own; the drill's conversion welds them to the
 * side faces' (`manifold/manifoldBufferGeometry.ts`). */
function appendCap(ring: readonly THREE.Vector2[], z: number, down: boolean, positions: number[], indices: number[]): void {
  const shape = new THREE.Shape([...ring]);
  const cap = new THREE.ShapeGeometry(shape);
  const pos = cap.getAttribute('position');
  const tris = cap.getIndex()!.array;
  const base = positions.length / 3;
  for (let i = 0; i < pos.count; i++) positions.push(pos.getX(i), pos.getY(i), z);
  for (let i = 0; i < tris.length; i += 3) {
    if (down) indices.push(base + tris[i], base + tris[i + 2], base + tris[i + 1]);
    else indices.push(base + tris[i], base + tris[i + 1], base + tris[i + 2]);
  }
  cap.dispose();
}

/**
 * The solid baseplate on `options.footprintPolygon`, undrilled (see the file header): the top cap on the slab's
 * edge (on its top chamfer's inner ring where it has one), the bottom cap on the bevel's (the slab's own with no
 * bevel), and between them the bevel's band, the slab's vertical band and the top chamfer's band, every ring paired
 * by index. Throws on a footprint of under three distinct points: there is no baseplate to build in it; and on a top
 * chamfer that leaves the slab's vertical band no height over the bevel.
 */
export function buildBaseplateGeometry(options: ExtendedBaseplateOptions): BaseplateGeometryResult {
  const plateThickness = options.baseplateThicknessMm;
  const { bottomZ } = options;
  const radialSegments = 16;

  const rings = computeBaseplateRings({
    footprintPolygon: options.footprintPolygon,
    plateThicknessMm: plateThickness,
    wallThicknessMm: options.wallThicknessMm ?? 3.0,
    bottomBevelMm: options.bottomBevelMm,
    ledgeInsets: options.ledgeInsets,
  });
  if (!rings) throw new Error(`baseplate: the footprint has under three distinct points (${options.footprintPolygon.length} given)`);

  // The screw holes, head recesses and pockets are drilled downstream (`manifold/manifoldBaseplate.ts`); the PCB
  // columns are `pcbColumnGenerator.ts`'s and the wall bosses the wall builders'.
  const zTop = bottomZ + plateThickness;
  const { slab, bottomFace } = rings;
  const hasBevel = rings.bottomBevelMm > 0.05;
  const chamferMm = options.topChamferMm ?? 0;
  if (chamferMm > 0 && !(plateThickness - chamferMm > (hasBevel ? rings.bottomBevelMm : 0))) {
    throw new Error(`baseplate: a ${chamferMm.toFixed(3)} mm top chamfer leaves a ${plateThickness} mm slab no edge over its ${rings.bottomBevelMm.toFixed(2)} mm bottom bevel`);
  }
  const topFace = chamferMm > 0 ? offsetRingUnfolded(slab, -chamferMm) : slab;
  const positions: number[] = [];
  const indices: number[] = [];
  appendCap(topFace, zTop, false, positions, indices);
  appendCap(bottomFace, bottomZ, true, positions, indices);

  // The side bands, bottom to top: the bevel's from the bottom face's edge up to the slab's edge, then the slab's
  // vertical band, then the top chamfer's from the slab's edge up and in to the top face's. With no bevel the bottom
  // face's edge is the slab's own and the vertical band starts on the floor.
  const ringAt = (ring: readonly THREE.Vector2[], z: number): number[] => {
    const base = positions.length / 3;
    ring.forEach((p) => positions.push(p.x, p.y, z));
    return ring.map((_, i) => base + i);
  };
  const levels = [
    ...(hasBevel ? [ringAt(bottomFace, bottomZ), ringAt(slab, bottomZ + rings.bottomBevelMm)] : [ringAt(slab, bottomZ)]),
    ...(chamferMm > 0 ? [ringAt(slab, zTop - chamferMm), ringAt(topFace, zTop)] : [ringAt(slab, zTop)]),
  ];
  const n = slab.length;
  for (let l = 0; l + 1 < levels.length; l++) {
    const lo = levels[l], hi = levels[l + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      indices.push(lo[i], lo[j], hi[j], lo[i], hi[j], hi[i]);
    }
  }

  const baseplateGeometry = new THREE.BufferGeometry();
  baseplateGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  baseplateGeometry.setIndex(indices);
  baseplateGeometry.computeVertexNormals();

  // The feet are placed before the baseplate is built (`baseplateFeetOf`) and drawn exactly where they are given, a
  // bumpon under each but the mount leg; with none, none.
  const bumpons = (options.feet ?? []).filter((f) => f.at !== 'mount');
  const rubberFeetGeometry =
    bumpons.length > 0
      ? buildRubberFeetGeometry(
          bumpons.map((f) => ({ x: f.x, y: f.y, deskZ: bottomZ - f.legHeightMm })),
          (options.bumponDiameterMm ?? resolveBumponCut().widthMm) / 2,
          radialSegments
        )
      : undefined;
  const tripodBossGeometry = options.hasTripodMount
    ? buildTripodBossGeometry(baseplateTripodCentre(rings.outer), bottomZ, radialSegments)
    : undefined;

  return { baseplateGeometry, rubberFeetGeometry, tripodBossGeometry };
}
