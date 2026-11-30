/**
 * tentBody.pads -- the tenting ring's bumpon pads: where the four stand.
 *
 * A PAD is a round foot inside the ring's outer face: its outermost point on that face, the rest reaching inward
 * under the case's bottom past the ring's inner face, so nothing of it shows from outside. It reaches `TENT_PAD_RIM_MM`
 * past the bumpon cut's edge all round (`bumponPocketOf`), so it is the cut's width and twice the rim across, round
 * on the desk. Its height and shape are the build's (`tentBody.build.ts`, `tentBody.foot.ts`).
 *
 * THE PLACES: four, one at each corner of the box round the case's bottom outline in the half's plan. Each stands at
 * the point inside the ring's outer face nearest its corner (`padAt`). A pad that meets a leg's shadow (the ring is
 * cut round the legs) slides along the outline to the nearest place either way whose pad clears every shadow (back
 * along the outline first, at a tie).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** How far a pad reaches past its bumpon cut's edge all round, mm. */
export const TENT_PAD_RIM_MM = 1;
/** The step a pad slides by, along the outline, mm. */
const ALONG_STEP_MM = 0.5;

/** A closed outline walked by its length: its whole length, the point at a length along it from its first point (any
 * length, read round the loop), and the length of the point of it nearest a point. */
interface Loop {
  lengthMm: number;
  at(alongMm: number): [number, number];
  nearestAlong(p: readonly [number, number]): number;
}

function loopOf(points: ReadonlyArray<readonly [number, number]>): Loop {
  const starts: number[] = [];
  const lengths: number[] = [];
  let lengthMm = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    starts.push(lengthMm);
    lengths.push(Math.hypot(x1 - x0, y1 - y0));
    lengthMm += lengths[i];
  }
  const at = (alongMm: number): [number, number] => {
    const s = ((alongMm % lengthMm) + lengthMm) % lengthMm;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    const [x0, y0] = points[lo];
    const [x1, y1] = points[(lo + 1) % points.length];
    const t = lengths[lo] > 0 ? (s - starts[lo]) / lengths[lo] : 0;
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  };
  const nearestAlong = (p: readonly [number, number]): number => {
    const n = Math.max(3, Math.ceil(lengthMm / ALONG_STEP_MM));
    let bestAlong = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i++) {
      const [x, y] = at((i * lengthMm) / n);
      const d2 = (x - p[0]) ** 2 + (y - p[1]) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestAlong = (i * lengthMm) / n; }
    }
    return bestAlong;
  };
  return { lengthMm, at, nearestAlong };
}

/** The box round a plan outline's points: its four corners. */
function boxCornersOf(outline: ReadonlyArray<readonly [number, number]>): Array<[number, number]> {
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/**
 * The four pads' centres on the ring whose middle line is `outline` (distinct points, closed), in the half's plan:
 * `padAt` gives the centre of the pad a plan point stands for, each corner of the outline's box takes its own, and
 * each is slid clear where `clearAt` says that pad meets a leg's shadow (see the header). Throws, named, when no place
 * on the outline clears the shadows.
 */
export function tentPadPlacesOf(
  outline: ReadonlyArray<readonly [number, number]>,
  padAt: (point: [number, number]) => [number, number],
  clearAt: (centre: [number, number]) => boolean,
): Array<[number, number]> {
  const loop = loopOf(outline);
  return boxCornersOf(outline).map((corner) => {
    const here = padAt(corner);
    return clearAt(here) ? here : slidClear(loop, loop.nearestAlong(corner), padAt, clearAt);
  });
}

/** The centre of the pad nearest `alongMm` along `loop` that is clear. */
function slidClear(
  loop: Loop, alongMm: number, padAt: (point: [number, number]) => [number, number], clearAt: (centre: [number, number]) => boolean,
): [number, number] {
  const here = padAt(loop.at(alongMm));
  if (clearAt(here)) return here;
  for (let d = ALONG_STEP_MM; d <= loop.lengthMm / 2; d += ALONG_STEP_MM) {
    for (const p of [padAt(loop.at(alongMm - d)), padAt(loop.at(alongMm + d))]) if (clearAt(p)) return p;
  }
  throw new Error(`no place on the ring's ${loop.lengthMm.toFixed(0)} mm outline clears the legs for a bumpon pad`);
}
