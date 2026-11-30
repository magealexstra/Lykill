/**
 * mountToWall.wallSeat.outline -- THE FLAT ENGINE'S WALLS (`OutlineWallRegion`, see `index.ts`): a wall's corners read on
 * the outline (`outlineCornersOf`), its face a line fitted to the outline's top edge over the part's span
 * (`wallLineAt`, `topEdgeAt`: the wall's own edge, which also says whether a point stands on the wall), a seat's place
 * on it (`outlinePlaceOf`) and a pose read back (`outlineReadOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { CORNER_BAND_SHARE, MAX_SLANT_DEG, WIDTH_SAMPLES, type FrameCorners, type P2, type PlaceRead, type PlaceReadBack } from './mountToWall.wallSeat.frame';

/** THE FLAT ENGINE'S CORNERS (see the header) on `turnedOutline`, the outline in the wall's frame starting at its
 * `startSign` end: the vertex in the band farthest toward the wall and its starting end together, and the one farthest
 * toward the wall and its other end. */
export function outlineCornersOf(turnedOutline: readonly P2[], startSign: 1 | -1): FrameCorners | null {
  let minY = Infinity, maxY = -Infinity;
  for (const p of turnedOutline) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const bandY = maxY - (maxY - minY) * CORNER_BAND_SHARE;
  const cornerToward = (sign: 1 | -1): P2 | null => {
    let corner: P2 | null = null;
    for (const p of turnedOutline) {
      if (p[1] < bandY) continue;
      if (corner === null || p[1] + sign * p[0] > corner[1] + sign * corner[0]) corner = p;
    }
    return corner;
  };
  const corner = cornerToward(startSign), far = cornerToward(startSign === 1 ? -1 : 1);
  return corner && far ? { corner, far } : null;
}

/** The flat wall's face as read over a width: the fitted line's y, its slant off the x axis (radians) and how far the
 * sampled edge strays from that line at most (`strayMm`: a straight stretch stays on it, a corner round does not). */
interface WallLine {
  y: number;
  slantRad: number;
  strayMm: number;
}

/** Why a flat wall's face does not read at a place: the edge is not under the place itself (`span`, the place's `x`,
 * off the wall), or the fitted line is too steep (`slant`, its angle in degrees). */
type WallLineMiss = { miss: 'span'; x: number } | { miss: 'slant'; deg: number };

/** The flat wall's face over the mount's width centred on `x` (the wall's frame), a side of the width with a sample off
 * the outline left out (see the header): the line at `x` (`WallLine`), or why it does not read there (`WallLineMiss`). */
function wallLineAt(outline: readonly P2[], x: number, widthMm: number): WallLine | WallLineMiss {
  const mid = WIDTH_SAMPLES / 2;
  const samples: (P2 | null)[] = [];
  for (let i = 0; i <= WIDTH_SAMPLES; i++) {
    const dx = -widthMm / 2 + (widthMm * i) / WIDTH_SAMPLES;
    const top = topEdgeAt(outline, x + dx);
    samples.push(top ? [dx, top.y] : null);
  }
  if (!samples[mid]) return { miss: 'span', x };
  const before = samples.slice(0, mid).every(Boolean), after = samples.slice(mid + 1).every(Boolean);
  const edge = samples.filter((s, i): s is P2 => s !== null && (i === mid || (i < mid ? before : after)));
  let sumY = 0, sumX = 0, sumXY = 0, sumXX = 0;
  for (const [dx, y] of edge) { sumY += y; sumX += dx; sumXY += dx * y; sumXX += dx * dx; }
  const n = edge.length;
  const varX = sumXX - (sumX * sumX) / n;
  const slope = varX > 1e-9 ? (sumXY - (sumX * sumY) / n) / varX : 0;
  const slantRad = Math.atan(slope);
  if (Math.abs(slantRad) > (MAX_SLANT_DEG * Math.PI) / 180) return { miss: 'slant', deg: (slantRad * 180) / Math.PI };
  // The line's y at the place itself (dx 0).
  const y = sumY / n - slope * (sumX / n);
  const strayMm = Math.max(...edge.map(([dx, ey]) => Math.abs(ey - y - slope * dx))) * Math.cos(slantRad);
  return { y, slantRad, strayMm };
}

/** The highest y where the vertical line at `x` crosses the outline: its top edge there; null off the outline. */
export function topEdgeAt(outline: readonly P2[], x: number): { y: number } | null {
  let best: { y: number } | null = null;
  for (let i = 0; i < outline.length; i++) {
    const [ax, ay] = outline[i];
    const [bx, by] = outline[(i + 1) % outline.length];
    if ((ax <= x && x < bx) || (bx <= x && x < ax)) {
      const y = ay + ((x - ax) / (bx - ax)) * (by - ay);
      if (best === null || y > best.y) best = { y };
    }
  }
  return best;
}

/** The flat place at frame x `x` on the wall's outline `turnedOutline`, its end's point `gapMm` off the fitted line;
 * `where` the refusal's numbers. */
export function outlinePlaceOf(turnedOutline: readonly P2[], x: number, widthMm: number, gapMm: number, where: () => string): PlaceRead {
  const line = wallLineAt(turnedOutline, x, widthMm);
  if ('miss' in line) {
    return {
      refused: line.miss === 'span'
        ? `the place off the wall: the wall's edge is not under the place at x ${line.x.toFixed(2)}; ${where()}`
        : `the slant: the wall's line ${line.deg.toFixed(1)} degrees off its axis, over ${MAX_SLANT_DEG}; ${where()}`,
    };
  }
  return { end: [x, line.y - gapMm / Math.cos(line.slantRad)], slantRad: line.slantRad, strayMm: line.strayMm };
}

/** The end's point `e` read back on the flat wall's outline `turnedOutline` at its own frame x (see the header); `null`
 * where its wall does not read it. */
export function outlineReadOf(turnedOutline: readonly P2[], e: P2, widthMm: number): PlaceReadBack | null {
  const line = wallLineAt(turnedOutline, e[0], widthMm);
  if ('miss' in line) return null;
  return { x: e[0], slantRad: line.slantRad, gapMm: (line.y - e[1]) * Math.cos(line.slantRad) };
}
