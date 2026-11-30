/**
 * mountToWall.outline.ts -- a PCB half's outline read in plan: its middle (`outlineMiddleOf`) and how far a ray from a
 * point meets it (`rayToOutlineMm`), for the seats a part is placed at (`mountToWall.pcbSeat.ts`) and the stand an MCU
 * takes (`mountToWall.mcuBayFit.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import type { LykillSide } from '@/types/lykillBoard.side';

/** The middle of `body`'s PCB outline in plan; the half's origin where the file gives none. */
export function outlineMiddleOf(board: LykillBoard, body: string): [number, number] {
  const contour = board.geometry.contours?.[body as LykillSide];
  if (!contour || contour.length === 0) return [0, 0];
  const xs = contour.map((p) => p[0]);
  const ys = contour.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** The nearest crossing of the outline `loop` along the ray from `from` the way `d` (a unit direction) points, its
 * distance; `null` where the ray meets none. */
export function rayToOutlineMm(from: readonly [number, number], d: readonly [number, number], loop: readonly (readonly [number, number])[]): number | null {
  let nearest: number | null = null;
  for (let i = 0; i < loop.length; i++) {
    const [ax, ay] = loop[i];
    const [bx, by] = loop[(i + 1) % loop.length];
    const [ex, ey] = [bx - ax, by - ay];
    const den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const [wx, wy] = [ax - from[0], ay - from[1]];
    const t = (wx * ey - wy * ex) / den;
    const s = (wx * d[1] - wy * d[0]) / den;
    if (t > 0 && s >= 0 && s <= 1 && (nearest === null || t < nearest)) nearest = t;
  }
  return nearest;
}
