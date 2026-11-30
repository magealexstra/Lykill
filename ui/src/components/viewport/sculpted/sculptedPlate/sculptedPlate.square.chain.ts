/**
 * sculptedPlate.square.chain.ts -- Square the Top's chains (`sculptedPlate.square.ts`): a group's far arc on the soup
 * (`farArc`, the top and bottom chains the skin runs from) and the footer's mapping of a chain onto the bar's near edge
 * (`barPlaces`, `placesOn`). Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { Soup } from './sculptedPlate.types';
import { edgeKey, sv } from './sculptedPlate.soup';

const p1 = (p: Vec3): string => `(${p.map((x) => x.toFixed(1)).join(', ')})`;

/** The places of a chain on a section's near edge (from `a` to `b`): the footer's mapping, as points; `straight` as
 * `barPlaces`. */
export function placesOn(chain: Vec3[], a: Vec3, b: Vec3, sgn: number, reachMm: number, straight?: readonly boolean[]): { pts: Vec3[]; crowded: number } {
  const dir = Math.sign(b[0] - a[0]) || 1, span = Math.abs(b[0] - a[0]);
  const { s, crowded } = barPlaces(chain, a[0], dir, span, sgn, reachMm, straight);
  return { pts: s.map((x): Vec3 => { const u = span > 0 ? x / span : 0; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }), crowded };
}

/** The arc of the boundary of `tris` from vertex `a` to vertex `b` that lies further beyond (`sgn` y), as vertices. */
export function farArc(S: Soup, tris: number[], a: number, b: number, sgn: number, what: string): number[] {
  const cnt = new Map<string, number>();
  for (const ti of tris) {
    const t = S.T[ti];
    for (let e = 0; e < 3; e++) { const k = edgeKey(t[e], t[(e + 1) % 3]); cnt.set(k, (cnt.get(k) ?? 0) + 1); }
  }
  const adj = new Map<number, number[]>();
  for (const [k, c] of cnt) {
    if (c !== 1) continue;
    const [u, v] = k.split('_').map(Number);
    adj.set(u, [...(adj.get(u) ?? []), v]);
    adj.set(v, [...(adj.get(v) ?? []), u]);
  }
  const nb = (v: number): number[] => {
    const n = adj.get(v) ?? [];
    if (n.length !== 2) throw new Error(`square the top: the ${what} outline is pinched or open at ${p1(sv(S, v))} (${n.length} edges)`);
    return n;
  };
  const loop = [a];
  let prev = a, cur = nb(a)[0];
  while (cur !== a) {
    if (loop.length > adj.size) throw new Error(`square the top: the ${what} outline does not close`);
    loop.push(cur);
    const n = nb(cur);
    const next = n[0] === prev ? n[1] : n[0];
    prev = cur;
    cur = next;
  }
  const k = loop.indexOf(b);
  if (k < 0) throw new Error(`square the top: the ${what} outline through ${p1(sv(S, a))} does not reach the other corner ${p1(sv(S, b))}`);
  const one = loop.slice(0, k + 1), two = [a, ...loop.slice(k).reverse()];
  const beyond = (arc: number[]): number => arc.reduce((acc, v) => acc + S.V[3 * v + 1] * sgn, 0) / arc.length;
  return beyond(one) >= beyond(two) ? one : two;
}

/** The footer's mapping of a chain onto the bar (see the header): per point its place along the bar from the first end,
 * 0 to `span`, strictly increasing; the chain runs from the bar's first end (at frame x `x0`) toward `dir` x, beyond is
 * `sgn` y; and how many points were crowded and spread. A point marked `straight` is not pushed: its place is straight
 * beyond it. A band's far corners are (`layRows`): pushed out along their bisector, each lands where the band's side
 * running toward the bar lands too, so the side's strip to the bar is a sliver on edge that the lean's push on a place
 * turns over; straight, the side's strip runs from the band's side to its far corner's place. */
export function barPlaces(pts: Vec3[], x0: number, dir: number, span: number, sgn: number, reachMm: number, straight?: readonly boolean[]): { s: number[]; crowded: number } {
  const n = pts.length;
  // each edge's outward normal in plan: the side beyond the chain, which runs with the outside on one hand
  const sOut = -dir * sgn;
  const en: [number, number][] = [];
  for (let i = 0; i + 1 < n; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy) || 1;
    en.push([(sOut * dy) / l, (-sOut * dx) / l]);
  }
  const pushed = pts.map((p, i): [number, number] => {
    if (straight?.[i]) return [p[0], p[1]];
    const a = en[Math.max(0, i - 1)], b = en[Math.min(n - 2, i)];
    let ox = a[0] + b[0], oy = a[1] + b[1];
    const l = Math.hypot(ox, oy);
    if (l < 1e-6) { ox = b[0]; oy = b[1]; } else { ox /= l; oy /= l; }
    return [p[0] + ox * reachMm, p[1] + oy * reachMm];
  });
  const s = pushed.map((q) => Math.max(0, Math.min(span, (q[0] - x0) * dir)));
  s[0] = 0;
  s[n - 1] = span;
  // anchors: the ends, and every point whose place is past the last anchor's and short of the far end
  const anchor = s.map((_, i) => i === 0 || i === n - 1);
  let last = 0;
  for (let i = 1; i < n - 1; i++) if (s[i] > last + 1e-6 && s[i] < span - 1e-6) { anchor[i] = true; last = s[i]; }
  let crowded = 0;
  for (let a = 0; a < n - 1; ) {
    let b = a + 1;
    while (!anchor[b]) b++;
    if (b > a + 1) {
      const lens = [0];
      for (let i = a; i < b; i++) lens.push(lens[lens.length - 1] + Math.hypot(pushed[i + 1][0] - pushed[i][0], pushed[i + 1][1] - pushed[i][1]));
      const total = lens[lens.length - 1];
      for (let i = a + 1; i < b; i++) {
        const u = total > 1e-9 ? lens[i - a] / total : (i - a) / (b - a);
        s[i] = s[a] + (s[b] - s[a]) * u;
        crowded++;
      }
    }
    a = b;
  }
  return { s, crowded };
}
