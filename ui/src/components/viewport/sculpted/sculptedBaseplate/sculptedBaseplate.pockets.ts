/**
 * sculptedBaseplate.pockets.ts -- where a welled baseplate's bumpon pockets stand at its screws.
 *
 * A bumpon pocket at a screw has two jobs: cover the hole's opening (a screw head's recess mouth, a magnet's seat), so
 * the bumpon hides the screw, and stay inside the plate's edge, so its rim is not cut open on the side. A screw near
 * the edge cannot have both with the pocket centred on it, so the pocket is slid inward off the screw: along the edge's
 * inward normal, by the least that puts its rim `EDGE_MARGIN_MM` inside the edge (`Foot.pocketAt`; the foot, the hole
 * and the leg stay at the screw). Where the slide the edge asks would uncover the hole's opening (the pocket is too
 * small for it), the pocket covers the opening and is named in a line of the collisions bar, how far its rim stands
 * into the margin.
 *
 * THE EDGE the pocket clears is the plate's bottom face: the pocket is cut up from that face, and the bottom bevel
 * (`BaseplateRings.bottomFace`, the slab's edge less the bevel) is the plate's edge there, wider at every height above
 * it. A rim inside that ring is inside the plate at every height the pocket reaches (the pocket is under the bevel's
 * height, the bump-on card's depth at most 1 mm over a 0.8 mm bevel; above the bevel the vertical edge and the top
 * chamfer stand further out than the pocket's top reaches).
 *
 * THE RADII: the pocket is cut as a circumscribed 12-gon (`holeRadiusMm`): its flats stand at the pocket's radius and its
 * corners further out. The pocket covers the hole's opening when the opening's own corners (the recess is cut the same
 * way) are inside the pocket's flats; it clears the edge when its corners are inside the ring.
 *
 * A foot on a leg has no slide: its pocket is in the leg's bottom face, inside a leg wider than the pocket, so the
 * plate's edge never meets its rim.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Foot } from '@/types/keyboardTypes.feet';
import type { FeetNumbers } from '../../enclosure/baseplateGenerator.legs';
import { holeRadiusMm } from '../../shell/shellCavity';
import { BUILD_TOLERANCE_MM } from '@/data/printFigures';

interface Point {
  x: number;
  y: number;
}

/** The wall left between a pocket's rim and the plate's edge, mm: the printed tolerance. */
const EDGE_MARGIN_MM = BUILD_TOLERANCE_MM;

/** The slide the iteration stops at when the rim is inside the margin to this much, mm: past float noise. */
const RIM_TOLERANCE_MM = 1e-6;

/** The most steps of the slide: one at a straight edge, a few at a bend, never near this. */
const SLIDE_STEPS_MAX = 64;

/** A pocket's slide at one screw. */
interface PocketSlide {
  /** The screw's place in the order of the half's screws, from 0. */
  screwIndex: number;
  /** How far the pocket stands from the screw, mm. */
  slideMm: number;
  /** How far its rim stands into the margin at the plate's edge, mm; 0 where it clears. */
  offEdgeMm: number;
}

export interface SlidPockets {
  feet: Foot[];
  slides: PocketSlide[];
  /** The pockets that stand into the margin, one line each, for the collisions bar. */
  issues: string[];
}

/** The signed distance from `p` to the ring `ring` (positive inside it, CCW) and the unit direction that leads inward
 * from the nearest edge point. */
function ringReach(p: Point, ring: readonly Point[]): { distanceMm: number; inwardX: number; inwardY: number } {
  let best = Infinity, qx = 0, qy = 0, edgeX = 0, edgeY = 0;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    const x = a.x + t * dx, y = a.y + t * dy;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best) { best = d; qx = x; qy = y; edgeX = dx; edgeY = dy; }
  }
  if (best < 1e-9) {
    const len = Math.hypot(edgeX, edgeY);
    return { distanceMm: 0, inwardX: -edgeY / len, inwardY: edgeX / len };
  }
  const sign = inside ? 1 : -1;
  return { distanceMm: sign * best, inwardX: (sign * (p.x - qx)) / best, inwardY: (sign * (p.y - qy)) / best };
}

/**
 * The pocket of radius `radiusMm` for a screw at `screw`: the centre slid inward from the screw until its rim is inside
 * `edge`, never further from the screw than `capMm`; and how far the rim stands past the edge there (0 where it
 * clears). Each step moves along the inward normal of the nearest edge point by the rim's reach past it, so a straight
 * edge is cleared in one step and a bend in a few.
 */
function slidePocket(screw: Point, radiusMm: number, edge: readonly Point[], capMm: number): { at: Point; offEdgeMm: number } {
  let at = screw;
  for (let step = 0; step < SLIDE_STEPS_MAX; step++) {
    const reach = ringReach(at, edge);
    const gapMm = radiusMm - reach.distanceMm;
    if (gapMm <= RIM_TOLERANCE_MM) return { at, offEdgeMm: 0 };
    let x = at.x + reach.inwardX * gapMm, y = at.y + reach.inwardY * gapMm;
    const fromScrew = Math.hypot(x - screw.x, y - screw.y);
    if (fromScrew > capMm) {
      x = screw.x + ((x - screw.x) * capMm) / fromScrew;
      y = screw.y + ((y - screw.y) * capMm) / fromScrew;
      at = { x, y };
      return { at, offEdgeMm: Math.max(0, radiusMm - ringReach(at, edge).distanceMm) };
    }
    at = { x, y };
  }
  return { at, offEdgeMm: Math.max(0, radiusMm - ringReach(at, edge).distanceMm) };
}

/**
 * `feet` with each bare pocket at a screw slid inward to clear `edge` while it covers its hole's opening: `holes` are the
 * baseplate's holes in the screws' order, each with the radius of the opening the pocket covers (`holeDiscsOf`), and
 * `edge` the plate's bottom face ring (see the file header). Every other foot is returned as it is.
 */
export function slideBumponPockets(input: {
  feet: readonly Foot[];
  numbers: FeetNumbers;
  holes: ReadonlyArray<{ x: number; y: number; radiusMm: number }>;
  edge: readonly Point[];
}): SlidPockets {
  const radiusMm = input.numbers.pocket.radiusMm;
  // The cut is a circumscribed polygon (`holeRadiusMm`): its flats stand at the pocket's radius, which is what covers, and
  // its corners reach `cornerRadiusMm`, which is what must clear the edge, by the margin.
  const cornerRadiusMm = holeRadiusMm(radiusMm) + EDGE_MARGIN_MM;
  const slides: PocketSlide[] = [];
  const issues: string[] = [];
  let screwIndex = 0;
  const feet = input.feet.map((foot): Foot => {
    if (foot.at !== 'screw') return foot;
    const index = screwIndex++;
    const hole = input.holes[index];
    if (!hole) throw new Error(`the bumpon at baseplate screw ${index + 1} has no hole at the same place in the baseplate's holes (${input.holes.length} given)`);
    if (foot.legHeightMm > 0) return foot;
    const screw = { x: foot.x, y: foot.y };
    const coverCapMm = Math.max(0, radiusMm - holeRadiusMm(hole.radiusMm));
    const slid = slidePocket(screw, cornerRadiusMm, input.edge, coverCapMm);
    const slideMm = Math.hypot(slid.at.x - screw.x, slid.at.y - screw.y);
    slides.push({ screwIndex: index, slideMm, offEdgeMm: slid.offEdgeMm });
    if (slid.offEdgeMm > RIM_TOLERANCE_MM) {
      const asked = slidePocket(screw, cornerRadiusMm, input.edge, Infinity).at;
      const askedMm = Math.hypot(asked.x - screw.x, asked.y - screw.y);
      issues.push(
        `bumpon pocket at baseplate screw ${index + 1} at (${foot.x.toFixed(1)}, ${foot.y.toFixed(1)}) stands ${slid.offEdgeMm.toFixed(2)} mm into the ${EDGE_MARGIN_MM} mm margin at the plate's edge: `
        + `the edge asks a ${askedMm.toFixed(2)} mm slide, the ${(2 * radiusMm).toFixed(1)} mm pocket over the hole's ${(2 * hole.radiusMm).toFixed(1)} mm opening allows ${coverCapMm.toFixed(2)} mm`,
      );
    }
    return slideMm > 0 ? { ...foot, pocketAt: slid.at } : foot;
  });
  return { feet, slides, issues };
}
