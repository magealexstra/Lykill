/**
 * sculptedPlate.loft.ts -- the loft between two facing socket bodies: within a matrix column
 * (along the socket y axis) and along a thumb row (x).
 *
 * The facing faces are taken out, the two openings' corners
 * matched by the rule (same sign on the other axis, same z level), and four quads stitched. "Same z level" is top to
 * top and foot to foot, each foot at its own socket's depth (every socket by its own box). `split: 'shorter'` cuts
 * each quad along its shorter diagonal (the thumb rows); `'fixed'` keeps the matrix's split, set by the boundary edge
 * order. A matrix socket comes in its column's frame (`inColumnFrame`), so a key spun by 90 or 180 matches its
 * neighbour's corners by their signs as a key at 0 does.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { KeyNamedError } from '../../validation/keyNamedError';
import {
  boundaryDirected,
  len3,
  liveTris,
  localOf,
  near,
  orientAgainst,
  removeTris,
  sub,
  sv,
} from './sculptedPlate.soup';
import type { CTri, Soup } from './sculptedPlate.types';

interface LoftResult {
  faceA: string;
  faceB: string;
  /** The corners the rule matched, for the log. */
  matches: string;
}

/** Lofts soup bodies `a` and `b` (socket indices) across their facing faces on `axis`. */
export function loftPair(
  S: Soup,
  sockets: SocketCriticalPoints3D[],
  a: number,
  b: number,
  axis: 'x' | 'y',
  split: 'fixed' | 'shorter',
): LoftResult {
  const ai = axis === 'y' ? 1 : 0, oi = 1 - ai, other = axis === 'y' ? 'x' : 'y';
  const cB = localOf(sockets[a], sockets[b].worldPosition);
  const cA = localOf(sockets[b], sockets[a].worldPosition);
  const cBv = [cB.x, cB.y, cB.z], cAv = [cA.x, cA.y, cA.z];
  if (Math.abs(cBv[ai]) < Math.abs(cBv[oi])) {
    throw new KeyNamedError(`${sockets[a].keyId}->${sockets[b].keyId}: next ${axis === 'y' ? 'row' : 'column'} is not along the socket ${axis} axis (local ${cB.x.toFixed(1)}, ${cB.y.toFixed(1)})`, [sockets[a].keyId, sockets[b].keyId]);
  }
  const faceA = cBv[ai] > 0 ? `side+${axis}` : `side-${axis}`;
  const faceB = cAv[ai] > 0 ? `side+${axis}` : `side-${axis}`;
  const remA = liveTris(S, (ti) => S.triBody[ti] === a && S.tag[ti] === faceA);
  const remB = liveTris(S, (ti) => S.triBody[ti] === b && S.tag[ti] === faceB);
  if (remA.length !== 2 || remB.length !== 2) throw new Error(`facing faces are not two triangles each (${remA.length}, ${remB.length})`);
  const loopA = [...new Set(remA.flatMap((ti) => S.T[ti]))];
  const loopB = [...new Set(remB.flatMap((ti) => S.T[ti]))];
  removeTris(S, (ti) => remA.includes(ti) || remB.includes(ti));

  // corners matched by the rule: same sign on the other axis, the same level (top to top, foot to foot: each socket's
  // foot at its own depth)
  const match = new Map<number, number>();
  const used = new Set<number>();
  const isTop = (v: number) => near(S.vLocal[v][2], 0);
  for (const u of loopA) {
    const lu = S.vLocal[u];
    const v = loopB.find((x) => !used.has(x) && Math.sign(S.vLocal[x][oi]) === Math.sign(lu[oi]) && isTop(x) === isTop(u));
    if (v === undefined) throw new KeyNamedError(`${sockets[a].keyId}->${sockets[b].keyId}: no corner of ${faceB} matches (${lu.map((x) => x.toFixed(0)).join(',')}) by ${other} sign and level`, [sockets[a].keyId, sockets[b].keyId]);
    match.set(u, v);
    used.add(v);
  }

  const bd = boundaryDirected(S, liveTris(S, (ti) => S.triBody[ti] === a));
  const bdB = boundaryDirected(S, liveTris(S, (ti) => S.triBody[ti] === b));
  const dl = (p: number, q: number) => len3(sub(sv(S, p), sv(S, q)));
  for (const [, [u, v]] of bd) {
    if (!match.has(u) || !match.has(v)) continue;
    const mu = match.get(u)!, mv = match.get(v)!;
    const lu = S.vLocal[u], lv = S.vLocal[v];
    const side = near(lu[oi], lv[oi])
      ? (lu[oi] > 0 ? `loft+${other}` : `loft-${other}`)
      : near(lu[2], lv[2]) ? (near(lu[2], 0) ? 'loftTop' : 'loftBottom') : 'loft?';
    const tris: CTri[] = split === 'shorter' && dl(u, mv) < dl(v, mu)
      ? [[v, u, mv], [u, mu, mv]]
      : [[v, u, mu], [v, mu, mv]];
    for (const t of tris) {
      const o = orientAgainst(orientAgainst(t, bd), bdB);
      S.T.push(o);
      S.tag.push(side);
      S.triBody.push(-1);
    }
  }
  const matches = `by ${other} sign and z level, ${[...match].map(([u, v]) => `${S.vLocal[u].map((x) => x.toFixed(0)).join(',')}->${S.vLocal[v].map((x) => x.toFixed(0)).join(',')}`).join(' ')}`;
  return { faceA, faceB, matches };
}
