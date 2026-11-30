/**
 * flatOutline.derive.ts -- the flat engine's outline, derived from the sockets.
 *
 * Every socket projects its collar outward in the plane, the projections union, the perimeter takes
 * the rim distance with round joins, and a PCB contour (when the board has one) joins the same
 * union pushed out by its tolerance gap. One construction path for PCB, custom flat and hybrid
 * boards: a PCB's presence only adds a shape to the union.
 *
 * Steps, all `CrossSection` (Clipper2), in order:
 *   1. collar loops to plan polygons, normalised CCW  (`shell/outline2d`'s `normalizeCcw`;
 *      the `'Positive'` fill rule drops a clockwise contour silently).
 *   2. union + `offsetRound(+wallThicknessMm + plateRimMm)`. The `CrossSection` constructor's own
 *      `'Positive'` fill performs the union of the overlapping collar rectangles
 *      (`manifold-encapsulated-types.d.ts`: "A boolean union operation ... is performed to combine
 *      overlapping polygons"), so the union and the offset are one call, not two.
 *   3. with a PCB contour, `offsetRound(pcb, pcbMarginMm + wallThicknessMm)` unioned in.
 *   4. closed by `offsetRound(+k).offsetRound(-k)` with k = wallThicknessMm:
 *      the grow bridges the gaps between neighbouring socket islands, the shrink puts the boundary
 *      back where it was, and what is left is one closed loop.
 *   5. `simplify(0.02)`.
 *
 * Round joins, never Miter, and 32 segments per 360 degrees (`CrossSection.offset(delta, 'Round', 2,
 * 32)`). Every WASM handle goes through `shell/outline2d`'s `outline2d.dispose.ts`.
 *
 * Nothing here is cut out of a 3D solid and nothing reads a user's stored contour: the outline is
 * derived, and the edit layer rides on top of it as offsets from `derivationKey`.
 *
 * The screw bosses' keep-outs are not a step here: the bosses are solved from this outline, so
 * their bumps are unioned downstream, once the screws are chosen, by the wall's step
 * (`flat/flatEdits/flatEdits.pcbClearance.ts` `applyWallSteps`), as are the screws' outline growth
 * (`flatEdits.outlineGrowth.ts`) and the plate edits.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel, Vec2 } from 'manifold-3d';
import {
  DEFAULT_ROUND_SEGMENTS,
  disposeAll,
  normalizeCcw,
  offsetRound,
  signedArea,
  toPolygons,
} from '../../shell/outline2d';
import { extractSocketCollarLoop } from '../../shell/socketSolid';
import type {
  FlatOutline,
  FlatOutlineMode,
  FlatOutlineParams,
  FlatOutlinePoint,
  FlatOutlineSockets,
} from './flatOutline.types';

/**
 * The `simplify()` epsilon on the finished outline: 0.02 mm. The shared `offsetRound` default is the
 * finer 0.005; the outline's own number is this one, so it is passed explicitly at every step below.
 */
export const FLAT_OUTLINE_SIMPLIFY_EPSILON_MM = 0.02;

const toPoints = (poly: Vec2[]): FlatOutlinePoint[] => poly.map(([x, y]) => ({ x, y }));

/** The polygon enclosing the most area: the outer boundary of the union, never one of its holes or
 * a stray sliver. */
const largestByArea = (polys: Vec2[][]): Vec2[] | null => {
  let best: Vec2[] | null = null;
  let bestArea = -1;
  for (const poly of polys) {
    if (poly.length < 3) continue;
    const area = Math.abs(signedArea(poly));
    if (area > bestArea) {
      bestArea = area;
      best = poly;
    }
  }
  return best;
};

/**
 * FNV-1a, 32 bit, hex. A short stable hash, not a cryptographic one -- `derivationKey` only has to
 * change when an input changes, so the edit layer can tell a re-derivation of the same
 * shape from a genuinely different one.
 */
function hashString(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Rounds to 1e-3 mm so floating-point noise in an unchanged pose does not churn the key. */
const q = (value: number): string => (Math.round(value * 1000) / 1000).toFixed(3);

function computeDerivationKey(
  sockets: FlatOutlineSockets,
  pcbContour: readonly FlatOutlinePoint[] | undefined,
  params: FlatOutlineParams,
): string {
  // A key with its own socket has its own collar, so its asset is part of the key; a key on the board's
  // socket adds nothing. The collar's own plan loop is in the key, so a change of its size changes the key.
  const socketPart = sockets
    .map((s) => `${s.keyId}:${q(s.worldPosition.x)},${q(s.worldPosition.y)},${q(s.worldRotation.z)}${s.socketAssetPath ? `@${s.socketAssetPath}` : ''}[${extractSocketCollarLoop(s).map((v) => `${q(v.x)},${q(v.y)}`).join(' ')}]`)
    .join(';');
  const pcbPart = pcbContour ? `pcb1:${pcbContour.map((p) => `${q(p.x)},${q(p.y)}`).join(' ')}` : 'pcb0';
  return hashString(
    [
      params.boardId,
      params.side,
      `w${q(params.wallThicknessMm)}`,
      `r${q(params.plateRimMm)}`,
      `m${q(params.pcbMarginMm)}`,
      pcbPart,
      socketPart,
    ].join('|'),
  );
}

/**
 * Derives the flat plate outline.
 *
 * `mf` is the resolved `manifold-3d` module: every step is a `CrossSection`, so the caller's memo
 * is gated on WASM readiness (`useEnclosureGeometries.hook.ts`'s `mfModule`, the same
 * readiness-flag pattern the baseplate drilling uses, in place of a store publish).
 *
 * Returns `null` when there is nothing to derive from (no evaluable collar loop and no PCB
 * contour); a caller treats that as "no outline yet", never as an empty board.
 */
export function deriveFlatOutline(
  mf: ManifoldToplevel,
  sockets: FlatOutlineSockets,
  pcbContour: readonly FlatOutlinePoint[] | undefined,
  params: FlatOutlineParams,
): FlatOutline | null {
  const { wallThicknessMm, plateRimMm, pcbMarginMm } = params;

  // ---- 1. the collar loops, in plan, CCW
  const collarPolys: Vec2[][] = [];
  for (const socket of sockets) {
    const loop = extractSocketCollarLoop(socket);
    if (loop.length < 3) continue;
    collarPolys.push(normalizeCcw(loop.map((v) => [v.x, v.y] as Vec2)));
  }

  const usablePcb = pcbContour && pcbContour.length >= 3 ? pcbContour : undefined;
  if (collarPolys.length === 0 && !usablePcb) return null;

  // ---- 2. union of the collars, pushed out by wall + rim. The outline is the wall's OUTER face,
  //      so the distance from a collar to it is the rim (collar to the wall's inner face) plus the
  //      wall's own thickness. `offsetRound` constructs the `'Positive'` CrossSection -- which
  //      unions the overlapping collars -- offsets it Round, simplifies and disposes its own
  //      handles.
  const rimmed = collarPolys.length > 0
    ? offsetRound(
        mf,
        collarPolys,
        wallThicknessMm + plateRimMm,
        DEFAULT_ROUND_SEGMENTS,
        FLAT_OUTLINE_SIMPLIFY_EPSILON_MM,
      )
    : [];

  // ---- 3. the PCB envelope: the contour pushed out by its tolerance gap plus the wall thickness,
  //      unioned in. A board with no PCB adds nothing here; a PCB-only half (no evaluable collar)
  //      is carried by this shape alone.
  let mode: FlatOutlineMode = 'socket';
  let merged: Vec2[][] = rimmed;
  if (usablePcb) {
    const pcbPoly = normalizeCcw(usablePcb.map((p) => [p.x, p.y] as Vec2));
    const envelope = offsetRound(
      mf,
      [pcbPoly],
      pcbMarginMm + wallThicknessMm,
      DEFAULT_ROUND_SEGMENTS,
      FLAT_OUTLINE_SIMPLIFY_EPSILON_MM,
    );
    merged = rimmed.length > 0 ? [...rimmed, ...envelope] : envelope;
    mode = rimmed.length > 0 ? 'hybrid' : 'pcb';
  }

  if (merged.length === 0) return null;

  // ---- 4 and 5. close the union and simplify. `merged` came straight out of `toPolygons()`, so its
  //      windings are already Clipper2's own (outer boundaries CCW, any genuine hole CW) and are
  //      handed back unchanged -- re-normalising every contour to CCW here would fill the holes.
  //      k = wall thickness: grow by k to bridge the gaps between socket
  //      islands, shrink by k to put the boundary back.
  const k = wallThicknessMm;
  const unioned = new mf.CrossSection(merged, 'Positive');
  const grown = unioned.offset(k, 'Round', 2, DEFAULT_ROUND_SEGMENTS);
  const shrunk = grown.offset(-k, 'Round', 2, DEFAULT_ROUND_SEGMENTS);
  const closed = shrunk.simplify(FLAT_OUTLINE_SIMPLIFY_EPSILON_MM);
  const polys = toPolygons(closed);
  disposeAll(closed, shrunk, grown, unioned);

  const outerPoly = largestByArea(polys);
  if (!outerPoly) return null;

  return {
    outer: toPoints(normalizeCcw(outerPoly)),
    mode,
    derivationKey: computeDerivationKey(sockets, usablePcb, params),
  };
}
