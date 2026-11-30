/**
 * sculptedPlate.square.parts.ts -- the bands Square the Top's bars take in. A BAND is a "neither" socket's box: a part
 * set in the faceplate (`SocketCriticalPoints3D.ownBand`, `faceplateSocketOf`) or a key in no column and no thumb row,
 * each a socket of the plate with its box its band; the bars take in any band above the keys as they take in keys.
 *
 * THE BAND'S CORNERS: its box's four top corners and four foot corners where its pose has it. Its REACH is the furthest
 * of its top corners beyond (`sgn` y), as a top socket's far corners give the section's reach.
 *
 * WHICH GROUP TAKES IT IN (`bandsOverGroup`): a band whose plan's x span overlaps the group's span (its first column's
 * outer far top corner to its last's) and whose reach stands beyond the group's top keys. A band whose nearest corner
 * stands within the keys' search bound (the web minimum and one key pitch beyond the keys' reach: the space the bar
 * would search) is taken in: the bars stand past it (`sculptedPlate.square.ts`, THE BANDS), and the band is one more
 * row of the group's skin (`sculptedPlate.square.rows.ts`). A band whose nearest corner lies past that bound is out of
 * the bars' reach: named for the bar, and the bar unchanged. A band over no group's span, or not beyond its top keys,
 * changes nothing: it is a lone piece the web ties in.
 *
 * UNDER THE SKIN (`cutUnderBands`): a band the bars cannot take in is a body of the plate unioned in, and the skin under
 * its footprint, from its box's bottom down through the plate, is cut away by its opening (`bandOpeningOf`, its corners
 * rounded by the part's declared radius, square for a key), so its socket's hole runs through into the case as every
 * key's does.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { toManifoldMat4 } from '../../shell/socketSolid';
import { bandOpeningOf } from './sculptedPlate.band';
import type { PlateSocket } from './sculptedPlate.types';

/** A band as the bars read it. */
export interface BarBand {
  s: PlateSocket;
  /** Its box's four top corners, in its rectangle's order. */
  corners: THREE.Vector3[];
  /** Its box's four foot corners, in the same order. */
  foot: THREE.Vector3[];
  /** The furthest of them beyond (`sgn` y), mm. */
  reach: number;
  /** The nearest of them beyond, mm. */
  nearest: number;
  /** Its plan's x span. */
  xMin: number;
  xMax: number;
}

/** A band's rectangle corners in local x and y signs, in order round it. */
const RECT: readonly [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/** The "neither" sockets `sockets` as bands, `sgn` the sign of "beyond" on y. */
export function barBandsOf(sockets: readonly PlateSocket[], sgn: number): BarBand[] {
  return sockets.map((s) => {
    const { halfX, halfY, depth } = s.tpl;
    const rect = (z: number): THREE.Vector3[] => RECT.map(([u, v]) => new THREE.Vector3(u * halfX, v * halfY, z).applyMatrix4(s.worldMatrix));
    const corners = rect(0);
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y * sgn);
    return { s, corners, foot: rect(-depth), reach: Math.max(...ys), nearest: Math.min(...ys), xMin: Math.min(...xs), xMax: Math.max(...xs) };
  });
}

/** The bands a group takes in and the ones past its reach (see the header): `xA`, `xB` its span's ends, `keyReach` its
 * top keys' reach, `boundMm` the furthest its search goes from the keys. */
export function bandsOverGroup(bands: readonly BarBand[], xA: number, xB: number, keyReach: number, boundMm: number): { taken: BarBand[]; out: BarBand[] } {
  const lo = Math.min(xA, xB), hi = Math.max(xA, xB);
  const over = bands.filter((b) => b.xMax > lo && b.xMin < hi && b.reach > keyReach);
  return { taken: over.filter((b) => b.nearest <= boundMm), out: over.filter((b) => b.nearest > boundMm) };
}

/** A taken band for the group's log line: its far corners' y and the bar's far edge `farY`. */
export function bandTakenLine(b: BarBand, sgn: number, farY: number): string {
  const far = [...b.corners].sort((p, q) => q.y * sgn - p.y * sgn).slice(0, 2);
  return `${b.s.keyId} (its band's far corners at ${far.map((c) => `(${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)})`).join(' and ')}; the bar's far edge at y ${farY.toFixed(2)}, ${(sgn * farY - b.reach).toFixed(2)} mm past them)`;
}

/** The plate `plate` with the skin under each band of `under` cut away (see the header, UNDER THE SKIN): each band's
 * opening from its box's bottom down past the plate's lowest point. Every handle made is pushed to `handles`. */
export function cutUnderBands(mf: ManifoldToplevel, plate: Manifold, under: readonly PlateSocket[], handles: Array<{ delete(): void } | null>): Manifold {
  if (!under.length) return plate;
  const { min, max } = plate.boundingBox();
  const through = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const keep = <T extends { delete(): void }>(x: T): T => { handles.push(x); return x; };
  const cuts = under.map((s) => {
    const down = keep(bandOpeningOf(mf, s.tpl.halfX, s.tpl.halfY, s.ownBand?.cornerMm ?? 0, 0, -s.tpl.depth - through, -s.tpl.depth, keep));
    return keep(down.transform(toManifoldMat4(s.worldMatrix)));
  });
  const cut = mf.Manifold.difference([plate, ...cuts]);
  handles.push(cut);
  return cut;
}

/** Whether the segments `p1`-`p2` and `q1`-`q2` cross or touch. */
function segmentsMeet(p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2): boolean {
  const turn = (a: Vec2, b: Vec2, c: Vec2): number => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const onSpan = (a: Vec2, b: Vec2, c: Vec2): boolean =>
    Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1]);
  const d1 = turn(q1, q2, p1), d2 = turn(q1, q2, p2), d3 = turn(p1, p2, q1), d4 = turn(p1, p2, q2);
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  return (d1 === 0 && onSpan(q1, q2, p1)) || (d2 === 0 && onSpan(q1, q2, p2)) || (d3 === 0 && onSpan(p1, p2, q1)) || (d4 === 0 && onSpan(p1, p2, q2));
}

/** Whether a closed loop is simple: no two of its edges that share no end meet. */
export function simpleLoop(loop: readonly Vec2[]): boolean {
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsMeet(loop[i], loop[(i + 1) % n], loop[j], loop[(j + 1) % n])) return false;
    }
  }
  return true;
}
