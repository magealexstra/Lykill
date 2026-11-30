/**
 * flatPlate.rim.ts -- the flat plate's thickened rim.
 *
 * The rule, flat engine only:
 *   - With a PCB (`useStandardPcb`) the plate is the socket zone and nothing thickens: the PCB's top is the
 *     zone's bottom less the solder clearance. A stored `rimThicknessMm` is ignored there.
 *   - With no PCB the rim thickness is `resolveRimThicknessMm(stored, zone)` (`shell/shellRim`, zone to
 *     8 mm). The plate's edge, at the full rim thickness and flat underneath, rests on the wall's top: the wall
 *     keeps its shape and its height, and its top datum is the collar datum less the rim thickness
 *     (`resolveFlatPlateRimMm`, read by the wall's datum, `enclosure/baseplateZDatums.ts`).
 *   - The underside, going away from a socket body's edge: flat at the zone for `RIM_TAPER_START_MM`, then
 *     `RIM_TAPER_SLOPE` (45 degrees) down to the rim thickness, then flat at the rim thickness
 *     (`rimThicknessAtMm`). Between sockets closer than the start distance nothing thickens.
 *   - The taper finishes before the wall: the rim band (`plateRimMm`, outermost socket to the wall's inner
 *     face) is at least `RIM_TAPER_START_MM` plus the extra thickness (`flatPlateRimBandMinMm`); the store raises
 *     the band to it when the rim thickness changes.
 *
 * The solid. The section (outline less the socket footprints) is extruded the whole rim thickness and one
 * cutter per socket is taken out of its underside: the footprint grown by a round offset, as a prism for the
 * start distance and then a frustum widening 1 mm per mm of depth (the footprint's Minkowski sum with a cone,
 * built as a hull of rounded outlines like `shell/shellRim`'s clearance cone). Where the cutters of two sockets
 * overlap, the plate keeps the zone. The 45 degrees are exact on the straight sides; at the corners the round
 * join is 32 segments per 360 degrees, a chord of the true cone.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d';
import { DEFAULT_ROUND_SEGMENTS, disposeAll } from '../../shell/outline2d';
import { RIM_TAPER_SLOPE, RIM_TAPER_START_MM, RIM_THICKNESS_MAX_MM, resolveRimThicknessMm } from '../../shell/shellRim';
import { socketPlateHeightMmOf } from '@/data/switchGeometry';
import type { SwitchType } from '@/types/keyboardTypes';

/** The rim thickness the flat plate builds with, mm: the zone with a PCB (the stored value is ignored there),
 * else the stored value or the engine's default (none: the zone) held to the zone and `RIM_THICKNESS_MAX_MM`.
 * `plateHeightMm` is the socket's own plate height (`socketPlateHeightMmOf`). */
export function resolveFlatPlateRimMm(input: {
  plateHeightMm: number;
  hasPcb: boolean;
  storedRimMm: number | null | undefined;
}): number {
  const zoneMm = input.plateHeightMm;
  return input.hasPcb ? zoneMm : resolveRimThicknessMm(input.storedRimMm, zoneMm);
}

/**
 * The words for a stored rim thickness the build did not take as stored, for the bar: ignored on a PCB board (the plate
 * is its zone), not a number, or held to the range; `null` where the stored value is built as it is, or none is stored.
 * Read to 0.1 mm, as every figure the bar names.
 */
export function rimHeldNote(input: {
  plateHeightMm: number;
  hasPcb: boolean;
  storedRimMm: number | null | undefined;
}): string | null {
  const { storedRimMm } = input;
  if (storedRimMm === null || storedRimMm === undefined) return null;
  const readMm = (mm: number): string => mm.toFixed(1);
  if (typeof storedRimMm !== 'number' || !Number.isFinite(storedRimMm)) {
    return `the stored plate rim thickness is not a number: the plate is built ${readMm(input.plateHeightMm)} mm thick`;
  }
  const builtMm = resolveFlatPlateRimMm(input);
  if (readMm(builtMm) === readMm(storedRimMm)) return null;
  return input.hasPcb
    ? `the stored plate rim thickness ${readMm(storedRimMm)} mm is not applied: a plate over a PCB is its zone thick, ${readMm(builtMm)} mm`
    : `the stored plate rim thickness ${readMm(storedRimMm)} mm is held to ${readMm(builtMm)} mm (the range runs from the zone, ${readMm(input.plateHeightMm)} mm, to ${readMm(RIM_THICKNESS_MAX_MM)} mm)`;
}

/** The least rim band (`plateRimMm`) at which the taper finishes before the wall's inner face, mm: the taper's
 * start distance plus the extra thickness. 0 for no extra: the band's own range holds. */
function flatPlateRimBandMinMm(extraMm: number): number {
  return extraMm > 0 ? RIM_TAPER_START_MM + extraMm / RIM_TAPER_SLOPE : 0;
}

/** The band floor for a store state (`plateRimMm`'s minimum), mm, rounded up to 0.1: with the flat board's
 * rim thickness set above its zone and no PCB, the taper's start plus the extra; else the slider's own 0.5. The zone is
 * the state's socket's own plate height (`socketPlateHeightMmOf`). */
export function plateRimMinFor(state: {
  socketVariant?: string | null;
  switchType: SwitchType;
  useStandardPcb?: boolean;
  rimThicknessMm?: number | null;
}): number {
  const hasPcb = Boolean(state.useStandardPcb);
  const plateHeightMm = socketPlateHeightMmOf(state.socketVariant, state.switchType);
  const zoneMm = plateHeightMm;
  const extraMm = resolveFlatPlateRimMm({ plateHeightMm, hasPcb, storedRimMm: state.rimThicknessMm }) - zoneMm;
  return Math.max(PLATE_RIM_SLIDER_MIN_MM, Math.ceil(flatPlateRimBandMinMm(extraMm) * 10 - 1e-9) / 10);
}

/** The Plate Rim slider's own lower bound, mm. */
const PLATE_RIM_SLIDER_MIN_MM = 0.5;

/** How far the cutters reach below the plate's bottom, mm, so no cutter face lies on it. */
const CUTTER_BELOW_MM = 1;
const RING_SEGMENTS = DEFAULT_ROUND_SEGMENTS;

/** A footprint's vertices grown by `radius` (a round offset), as 3D points at height `z`: a hull of two of them is the
 * footprint's Minkowski sum with a cone (the rim's cutters, the band depth's bosses and pockets). */
export function grownRing(footprint: ReadonlyArray<{ x: number; y: number }>, radius: number, z: number): Vec3[] {
  const pts: Vec3[] = [];
  for (const v of footprint) {
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const a = (2 * Math.PI * i) / RING_SEGMENTS;
      pts.push([v.x + radius * Math.cos(a), v.y + radius * Math.sin(a), z]);
    }
  }
  return pts;
}

/**
 * The cutter under one socket footprint: from the zone's underside `zoneZ` down past the rim's underside
 * `rimZ`, `RIM_TAPER_START_MM` out of the footprint at `zoneZ` and widening `RIM_TAPER_SLOPE` per mm below.
 * The caller owns it.
 */
function rimCutter(mf: ManifoldToplevel, footprint: ReadonlyArray<{ x: number; y: number }>, zoneZ: number, rimZ: number): Manifold {
  const bottomZ = rimZ - CUTTER_BELOW_MM;
  const frustum = mf.Manifold.hull([
    ...grownRing(footprint, RIM_TAPER_START_MM, zoneZ),
    ...grownRing(footprint, RIM_TAPER_START_MM + (zoneZ - bottomZ) * RIM_TAPER_SLOPE, bottomZ),
  ]);
  return frustum;
}

/**
 * The plate's body from its section: extruded the whole rim thickness from the collar datum `plateTopZMm`,
 * the underside cut back to the zone around every socket (see the header). Returns a new solid; the caller
 * owns it and the section. Without an extra (`rimMm` at the zone) it is the plain slab.
 */
export function buildFlatPlateBody(
  mf: ManifoldToplevel,
  section: { extrude(height: number): Manifold },
  footprints: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>>,
  plateTopZMm: number,
  zoneMm: number,
  rimMm: number,
): Manifold {
  if (!(rimMm > zoneMm + 1e-6)) return section.extrude(zoneMm).translate(0, 0, plateTopZMm - zoneMm);
  const zoneZ = plateTopZMm - zoneMm;
  const rimZ = plateTopZMm - rimMm;
  const full = section.extrude(rimMm).translate(0, 0, rimZ);
  const cutters = footprints.filter((f) => f.length >= 3).map((f) => rimCutter(mf, f, zoneZ, rimZ));
  if (cutters.length === 0) return full;
  const cutter = mf.Manifold.union(cutters);
  const body = full.subtract(cutter);
  disposeAll(full, cutter, ...cutters);
  return body;
}
