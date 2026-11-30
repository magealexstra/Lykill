/**
 * sculptedWalls.plumb.ts -- the end face's geometry (the end face is plumb),
 * read by `sampleSkin` (`sculptedWalls.skins.ts`) to start the inner skin's curve: where along the plate the
 * underside sits straight below the edge (`plumbUnder`, the root of `u = width - depth(u) * slope` by bisection), read
 * along the plate's own direction.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** How far out along the plate (`u`, mm; negative behind the socket's edge) the end face's bottom sits:
 * the root of `u = width - depth(u) * slope`, `slope` the column's rise per mm along the plate over its up's
 * vertical part (the tilt's tangent), `depth(u)` the plate's underside depth there. The bracket widens until it
 * holds the root; bisection then. */
export function plumbUnder(width: number, slope: number, depth: (u: number) => number): number {
  const g = (u: number): number => u - width + depth(u) * slope;
  let lo = -width, hi = width;
  for (let k = 0; k < 64 && g(lo) > 0; k++) lo -= 8;
  for (let k = 0; k < 64 && g(hi) < 0; k++) hi += 8;
  for (let it = 0; it < 48; it++) { const m = (lo + hi) / 2; if (g(m) < 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
