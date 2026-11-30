/**
 * flatPlate.insertColumns.ts -- the plate's heat-set insert columns, opening on its underside.
 * Two features build them, each with its own flat:
 *   - the hidden-screw faceplate (the rule in `flat/flatEdits/flatEdits.hiddenScrews.ts`): no hole and no
 *     recess in the top face; at each case screw the insert opens on a flat the case's stadium meets;
 *   - the faceplate-mounted PCB (the fit rule in `flat/flatEdits/flatEdits.caseStack.ts`): at each PCB
 *     mounting hole the insert opens on the PCB's top face, and the PCB is screwed up into it from below, through its
 *     own hole, the head under the PCB.
 *
 * At each hole a column, the catalog boss's radius, runs from the flat up into the socket zone's slab
 * (`COLUMN_INTO_SLAB_MM` over its underside), less any switch's keep-out it would enter, and is unioned with the plate:
 * where the plate is thick enough the column stands wholly inside it; where it is not, the column hangs under the plate
 * down to the flat. Once the socket bodies are in, the insert's hole (the catalog's pocket and melt chamber) is cut up
 * from the flat, blind, its pocket's end `FASTENER_PLASTIC_MM` or more under the top face, the chamber inside that
 * cap. A blind hole: the plate's genus is its sockets' alone.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SOLID_SEGMENTS, placeCavitySolid, type CavityProfile } from '../../shell/shellCavity';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { disposeAll } from '../../shell/outline2d';

/** How far a column reaches up into the socket zone's slab over its underside, mm: a solid overlap for the union. */
const COLUMN_INTO_SLAB_MM = 0.5;

/** One set of the plate's insert columns: the flat their holes open on (z), the column's radius, and the hole. */
export interface FlatPlateInsertColumns {
  flatZ: number;
  columnRadiusMm: number;
  cavity: CavityProfile;
}

/** The faceplate-mounted PCB's columns: one at each PCB mounting hole, `insert.flatZ` the PCB's top
 * face. Absent with the baseplate mount, or where the switch's stack does not hold the insert. */
export interface FlatPlatePcbMount {
  holes: readonly { x: number; y: number }[];
  insert: FlatPlateInsertColumns;
}

/**
 * The plate `body` with a column at each of `holes` (see the file header): `plateTopZMm` the top face, `zoneMm` the
 * socket zone's depth under it. `keepOut`, when given, is taken off the columns before they join the plate: the
 * switches' keep-out (`shell/shellKeepOut`'s switch tier, `socketKeepOutSolid`), so a column beside a socket never enters the
 * space its switch's housing stands in (a PCB's mounting holes sit between the switches). Returns a new solid; the
 * caller still owns `body` and `keepOut`. The holes are cut afterwards (`cutFlatPlateInsertHoles`).
 */
export function addFlatPlateInsertColumns(
  mf: ManifoldToplevel,
  body: Manifold,
  holes: readonly { x: number; y: number }[],
  insert: FlatPlateInsertColumns,
  plateTopZMm: number,
  zoneMm: number,
  keepOut: Manifold | null = null,
): Manifold {
  const columnTopZ = plateTopZMm - zoneMm + COLUMN_INTO_SLAB_MM;
  const height = columnTopZ - insert.flatZ;
  if (holes.length === 0 || height <= 1e-6) return body.translate(0, 0, 0);
  const bare = mf.Manifold.cylinder(height, insert.columnRadiusMm, insert.columnRadiusMm, SOLID_SEGMENTS);
  const columns = holes.map((h) => bare.translate([h.x, h.y, insert.flatZ]));
  const joined = mf.Manifold.union(columns);
  const clipped = keepOut ? joined.subtract(keepOut) : null;
  const solid = mf.Manifold.union([body, clipped ?? joined]);
  disposeAll(bare, joined, clipped, ...columns);
  return solid;
}

/**
 * The plate `body` with the insert's hole cut up from the flat at each of `holes`, blind. Cut last, after the socket
 * bodies are unioned in: a PCB mounting hole beside a socket has its hole through that socket body's corner too, so the
 * insert always has its whole hole. Returns a new solid; the caller still owns `body`.
 */
export function cutFlatPlateInsertHoles(
  mf: ManifoldToplevel,
  body: Manifold,
  holes: readonly { x: number; y: number }[],
  insert: FlatPlateInsertColumns,
): Manifold {
  if (holes.length === 0) return body.translate(0, 0, 0);
  const cavities = holes.map((h) => placeCavitySolid(mf, insert.cavity, h.x, h.y, insert.flatZ, 'up'));
  const cut = mf.Manifold.union(cavities);
  const solid = body.subtract(cut);
  disposeAll(cut, ...cavities);
  return solid;
}
