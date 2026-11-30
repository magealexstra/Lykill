/**
 * hardwareGauge.label.ts -- the labels cut beside each gauge, sized to the stroke rule: the size alone, cut STRAIGHT
 * THROUGH the gauge's 1 mm strip, at the smallest cap height at which every glyph of every label still holds the rule
 * (the same height on every label of a gauge) with every stroke at least 0.8 mm (two 0.4 mm lines) and at least 0.8 mm
 * of solid between strokes. A label whose strokes or counters miss the 0.8 mm rule even at the largest height is
 * refused and named. The solid left between strokes (the gap between two letters) is held to the same 0.8 mm by
 * opening the letter spacing. At least 2 mm of solid lies between a letter and any cavity (`hardwareGauge.layout.ts`).
 *
 * A cut straight through leaves a letter's counter (the 4, 6, A, D, O, P) as a loose island, so each counter is bridged:
 * a `LABEL_BRIDGE_MM` wide strip of the plate is left running from the counter out through the letter (down, else
 * right, left or up, the first that holds the rule), which keeps the island joined to the plate (a stencil's bridge).
 * A bridged letter is one piece of cut.
 *
 * Widths are read by morphology on the outline itself: eroding by r keeps the outline's topology
 * (its pieces and contours) while every stroke is wider than 2r; dilating by r keeps it while every
 * solid gap is wider than 2r. The width read is 2r at the last step that kept it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CrossSection, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { signedArea, toPolygons } from '../shell/outline2d';
import { layOutGlyphs, type GaugeFont } from './hardwareGauge.font';
import type { GaugeLabelOutline } from './hardwareGauge.types';

/** The cap heights tried, smallest first, mm: the first at which every glyph holds the rule is the gauge's. */
const LABEL_CAP_HEIGHT_FROM_MM = 2.0;
const LABEL_CAP_HEIGHT_TO_MM = 6.0;
const LABEL_CAP_HEIGHT_STEP_MM = 0.1;
const LABEL_MIN_STROKE_MM = 0.8;
const LABEL_MIN_SOLID_MM = 0.8;
/** The width of the plate left across a letter's cut to hold its counter, mm: a little over the solid rule. */
const LABEL_BRIDGE_MM = 1.0;
/** Least solid between a letter and any cavity, mm. */
export const LABEL_CAVITY_CLEARANCE_MM = 2.0;

const TRACKING_STEP_MM = 0.05;
const TRACKING_MAX_MM = 2.0;
/** Offset step of the width probe, mm: widths read in steps of twice this. */
const PROBE_STEP_MM = 0.01;
/** Probe steps taken at once before the single steps. */
const PROBE_COARSE_STEPS = 5;

type Polygons = Array<Array<[number, number]>>;

function signature(cs: CrossSection): string {
  const parts = cs.decompose();
  const s = `${parts.length}/${cs.numContour()}`;
  parts.forEach((p) => p.delete());
  return s;
}

/** 2r at the last offset step (erosion `sign` -1, dilation +1) that kept the outline's topology,
 * read up to `limitMm`. */
function morphologicalWidthMm(mf: ManifoldToplevel, polygons: Polygons, sign: -1 | 1, limitMm: number): number {
  const base = new mf.CrossSection(polygons, 'NonZero');
  const before = signature(base);
  const steps = Math.round(limitMm / 2 / PROBE_STEP_MM);
  const keeps = (k: number): boolean => {
    const moved = base.offset(sign * k * PROBE_STEP_MM, 'Round');
    const same = !moved.isEmpty() && signature(moved) === before;
    moved.delete();
    return same;
  };
  let kept = 0;
  try {
    // Coarse steps to the first change, then single steps back over the last coarse interval.
    let k = PROBE_COARSE_STEPS;
    while (k <= steps && keeps(k)) { kept = k; k += PROBE_COARSE_STEPS; }
    for (let j = kept + 1; j < Math.min(k, steps + 1) && keeps(j); j++) kept = j;
  } finally {
    base.delete();
  }
  return 2 * kept * PROBE_STEP_MM;
}

/** Do the strokes (the letter cut) and the solid between them all hold the 0.8 mm rule? (Read only as far as the
 * rule.) */
function holdsRule(mf: ManifoldToplevel, polygons: Polygons): boolean {
  const limitMm = Math.max(LABEL_MIN_STROKE_MM, LABEL_MIN_SOLID_MM);
  return morphologicalWidthMm(mf, polygons, -1, limitMm) >= LABEL_MIN_STROKE_MM - 1e-9
    && morphologicalWidthMm(mf, polygons, 1, limitMm) >= LABEL_MIN_SOLID_MM - 1e-9;
}

type BridgeDirection = 'down' | 'right' | 'left' | 'up';
const BRIDGE_DIRECTIONS: readonly BridgeDirection[] = ['down', 'right', 'left', 'up'];
/** A bridge reaches this far past the letter's box, mm: out of the ink, short of the next letter's. */
const BRIDGE_OVERSHOOT_MM = 0.1;
/** A bridge starts this far inside the counter, mm. */
const BRIDGE_INSET_MM = 0.1;

/** `part` with its first counter bridged toward `direction`: a `LABEL_BRIDGE_MM` wide strip from the counter's middle
 * out through the ink, taken out of the cut, so the counter's island stays joined to the plate. */
function bridged(mf: ManifoldToplevel, part: CrossSection, counter: Vec2[], direction: BridgeDirection, toMiddle: boolean): CrossSection {
  const box = part.bounds();
  const xs = counter.map((p) => p[0]), ys = counter.map((p) => p[1]);
  const [cxMin, cxMax, cyMin, cyMax] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const cx = (cxMin + cxMax) / 2;
  const cy = (cyMin + cyMax) / 2;
  const w = LABEL_BRIDGE_MM;
  const o = BRIDGE_OVERSHOOT_MM;
  // The strip runs in to the counter's middle, or only a little inside its edge on that side (so it never reaches the ink
  // past a slanted counter, as a triangle's).
  const i = BRIDGE_INSET_MM;
  const [x0, y0, x1, y1] =
    direction === 'down' ? [cx - w / 2, box.min[1] - o, cx + w / 2, toMiddle ? cy : cyMin + i]
    : direction === 'up' ? [cx - w / 2, toMiddle ? cy : cyMax - i, cx + w / 2, box.max[1] + o]
    : direction === 'right' ? [toMiddle ? cx : cxMax - i, cy - w / 2, box.max[0] + o, cy + w / 2]
    : [box.min[0] - o, cy - w / 2, toMiddle ? cx : cxMin + i, cy + w / 2];
  const bare = mf.CrossSection.square([x1 - x0, y1 - y0]);
  const strip = bare.translate([x0, y0]);
  const out = part.subtract(strip);
  bare.delete();
  strip.delete();
  return out;
}

/** One connected piece of ink with every counter bridged: each counter takes the first direction (down, right, left, up)
 * (running in to the counter's middle, or only to its edge) that leaves the strokes and the solid between them at the
 * rule, else down. */
function bridgePart(mf: ManifoldToplevel, part: CrossSection): CrossSection {
  let cur = part;
  for (let guard = 0; guard < 8; guard++) {
    const counter = toPolygons(cur).find((poly) => signedArea(poly) < 0);
    if (!counter) break;
    const options = BRIDGE_DIRECTIONS.flatMap((d) => [true, false].map((toMiddle) => bridged(mf, cur, counter, d, toMiddle)));
    const pick = options.findIndex((o) => holdsRule(mf, toPolygons(o)));
    const chosen = options[pick < 0 ? 0 : pick];
    options.forEach((o) => { if (o !== chosen) o.delete(); });
    if (cur !== part) cur.delete();
    cur = chosen;
  }
  return cur;
}

/** `cs` with every counter bridged (see `bridgePart`); `cs` itself when nothing has one. */
function bridgeCounters(mf: ManifoldToplevel, cs: CrossSection): CrossSection {
  const parts = cs.decompose();
  if (!parts.some((p) => toPolygons(p).some((poly) => signedArea(poly) < 0))) {
    parts.forEach((p) => p.delete());
    return cs;
  }
  const done = parts.map((p) => bridgePart(mf, p));
  const all = mf.CrossSection.union(done);
  parts.forEach((p) => p.delete());
  done.forEach((p) => { if (!parts.includes(p)) p.delete(); });
  return all;
}

/** `text` laid out as one resolved outline, its counters bridged, its ink starting at x 0 (the 2 mm to a cavity is
 * measured from the ink, not from the first glyph's side bearing). */
function outlinePolygons(mf: ManifoldToplevel, font: GaugeFont, text: string, capHeightMm: number, trackingMm: number) {
  const contours = layOutGlyphs(font, text, capHeightMm, trackingMm).flatMap((g) => g.contours);
  const laid = new mf.CrossSection(contours, 'NonZero');
  const cs = bridgeCounters(mf, laid);
  const bounds = cs.bounds();
  const polygons: Polygons = toPolygons(cs).map((poly) => poly.map((p) => [p[0] - bounds.min[0], p[1]] as [number, number]));
  const pieces = cs.decompose();
  const inkPieces = pieces.length;
  pieces.forEach((p) => p.delete());
  if (cs !== laid) cs.delete();
  laid.delete();
  return { polygons, bounds, inkPieces };
}

/** Asserts every glyph of `text` holds the stroke and counter rule at `capHeightMm`; throws, naming
 * the label and the glyphs that miss. */
function assertGlyphsHold(mf: ManifoldToplevel, font: GaugeFont, text: string, capHeightMm: number): void {
  const failing = [...new Set(text.split(''))].filter((ch) => {
    const contours = layOutGlyphs(font, ch, capHeightMm, 0).flatMap((g) => g.contours);
    return contours.length > 0 && !holdsRule(mf, contours);
  });
  if (failing.length > 0) {
    throw new Error(
      `label "${text}": glyph(s) "${failing.join('')}" do not hold ${LABEL_MIN_STROKE_MM} mm strokes and gaps at a ${capHeightMm} mm cap height`,
    );
  }
}

/** `text` at `capHeightMm`, its letter spacing opened until the gaps between letters hold. */
function fitTracking(mf: ManifoldToplevel, font: GaugeFont, text: string, capHeightMm: number): GaugeLabelOutline {
  const steps = Math.round(TRACKING_MAX_MM / TRACKING_STEP_MM);
  for (let k = 0; k <= steps; k++) {
    const trackingMm = k * TRACKING_STEP_MM;
    const { polygons, bounds, inkPieces } = outlinePolygons(mf, font, text, capHeightMm, trackingMm);
    if (!holdsRule(mf, polygons)) continue;
    return {
      polygons,
      inkPieces,
      widthMm: bounds.max[0] - bounds.min[0],
      minY: bounds.min[1],
      maxY: bounds.max[1],
    };
  }
  throw new Error(`label "${text}": no letter spacing up to ${TRACKING_MAX_MM} mm keeps ${LABEL_MIN_SOLID_MM} mm between letters`);
}

/** The smallest cap height at which every glyph of every `texts` holds the stroke and counter rule; throws, naming the
 * labels, when none up to the largest does. */
function smallestCapHeightMm(mf: ManifoldToplevel, font: GaugeFont, texts: string[]): number {
  const steps = Math.round((LABEL_CAP_HEIGHT_TO_MM - LABEL_CAP_HEIGHT_FROM_MM) / LABEL_CAP_HEIGHT_STEP_MM);
  let last: unknown = null;
  for (let k = 0; k <= steps; k++) {
    const capHeightMm = Math.round((LABEL_CAP_HEIGHT_FROM_MM + k * LABEL_CAP_HEIGHT_STEP_MM) * 100) / 100;
    try {
      texts.forEach((t) => assertGlyphsHold(mf, font, t, capHeightMm));
      return capHeightMm;
    } catch (err) {
      last = err;
    }
  }
  throw last instanceof Error ? last : new Error('label: no cap height holds the stroke rule');
}

/**
 * Every label at one cap height, the smallest that holds the rule for all of them, each with its own letter spacing.
 * Keyed by text. A label whose glyphs cannot hold the stroke rule even at the largest height is refused
 * (`assertGlyphsHold`), named, not silently enlarged.
 */
export function fitGaugeLabels(mf: ManifoldToplevel, font: GaugeFont, texts: string[]): Map<string, GaugeLabelOutline> {
  const unique = [...new Set(texts)];
  const capHeightMm = smallestCapHeightMm(mf, font, unique);
  return new Map(unique.map((t) => [t, fitTracking(mf, font, t, capHeightMm)]));
}
