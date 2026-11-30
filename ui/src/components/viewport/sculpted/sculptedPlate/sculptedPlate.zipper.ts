/**
 * sculptedPlate.zipper.ts -- the join between two chains of bodies (matrix column to column along
 * x; thumb row to row along y), with the end-closure cap.
 *
 * The facing ribbons are taken out, each opening
 * walked into a top and a bottom chain, the chains run the same way, an overhanging end capped where the
 * options ask (every overhang with `cap`, or one longer than `capOverMm`: the column joins' rule,
 * `COLUMN_CAP_OVERHANG_MM`) by the shorter chain's end-face plane cut into the longer chain's top edge, a vertex
 * inserted on a socket edge or the nearer corner taken in a loft gap or within `capSnapMm` of a corner; the chains
 * zipped by the rule (the shortest cross edge, or arc-length fraction), and one quad closes each end: across the cap,
 * or on an end left uncapped the chord from the shorter chain's end to the longer chain's far corner.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec3 } from 'manifold-3d';
import {
  boundaryDirected,
  boundaryLoop,
  dot,
  isLive,
  len3,
  liveTris,
  localOf,
  near,
  orientAgainst,
  removeTris,
  restoreTris,
  splitEdge,
  sub,
  sv,
  v3,
} from './sculptedPlate.soup';
import type { CTri, PlateSocket, Soup, ZipperRule } from './sculptedPlate.types';
import { KeyNamedError } from '../../validation/keyNamedError';

/** A column join's end is capped where one chain overhangs the other by more than this, mm: one key pitch. Past a
 * row, the chord closure runs from the shorter chain's end corner to the longer chain's far corner over the longer
 * chain's own side, and where the shorter chain stands higher or further out that chord is a plumb fin over the side,
 * no key's surface. A step of a row or less keeps the chord, the web across it. */
export const COLUMN_CAP_OVERHANG_MM = 19;

interface JoinOptions {
  /** A thumb join's label; a labelled join tolerates a majority ribbon side and says so. */
  label?: string;
  axis?: 'x' | 'y';
  rule?: ZipperRule;
  /** Every overhanging end capped, however short its overhang. */
  cap?: boolean;
  /** An end whose overhang is longer than this is capped; a shorter one keeps the chord closure. Absent (and `cap`
   * off): no end is capped. */
  capOverMm?: number;
  /** The chains' start end is closed by something built after the join (a Square the Top group's skin to its bar):
   * never capped by `capOverMm`. */
  startUncapped?: boolean;
  /** A cap crossing within this of a socket corner takes the corner (default 0: split anywhere
   * inside the edge's middle 96 percent, the reference's rule). */
  capSnapMm?: number;
  /** The bodies of the piece chain B is part of, when it is more than its own chain (Square the Top's bars:
   * a finger group, its columns zipped and skinned to its bar, joins the groups before it as one piece). Every
   * triangle of those bodies, or between them only, is B's. Absent: chain B's own bodies and lofts. */
  piece?: number[];
}

interface JoinResult {
  log: string;
  /** What the join was built with that is not as asked, one line each, for the bar (a chain point with no position). */
  warnings: string[];
}

interface Chains { top: number[]; bot: number[] }

/** The sides two chains face each other by on `axis` (`sA` every body of chain A's, `sB` chain B's: +1 or -1), each
 * body voting by where the other chain's nearest body lies in its own frame (the frame its side faces are tagged in, a
 * matrix socket's its column's, `inColumnFrame`, so a column with a key spun by 90 or 180 sees one side; a far body of
 * a curled, rolled column reads its height across the key and can land on the wrong side);
 * `unanimous` when no body votes against its chain's side. The zipper removes these sides; the join lean reads them
 * as inside the piece. */
export function chainSides(
  sockets: PlateSocket[], colA: number[], colB: number[], axis: 'x' | 'y',
): { sA: number; sB: number; unanimous: boolean } {
  const coord = (v: THREE.Vector3) => (axis === 'x' ? v.x : v.y);
  const nearest = (s: number, chain: number[]) => {
    const p = sockets[s].worldPosition;
    return chain.reduce((m, c) => (sockets[c].worldPosition.distanceTo(p) < sockets[m].worldPosition.distanceTo(p) ? c : m));
  };
  const cB = colA.map((a) => coord(localOf(sockets[a], sockets[nearest(a, colB)].worldPosition)));
  const cA = colB.map((b) => coord(localOf(sockets[b], sockets[nearest(b, colA)].worldPosition)));
  // the matrix requires every body of a column to see the neighbour column on one side; a thumb row
  // takes the majority side and says so
  const vote = (xs: number[]) => {
    const pos = xs.filter((x) => x > 0).length;
    return pos * 2 === xs.length ? Math.sign(xs[0]) : pos * 2 > xs.length ? 1 : -1;
  };
  const sA = vote(cB), sB = vote(cA);
  return { sA, sB, unanimous: cB.every((x) => Math.sign(x) === sA) && cA.every((x) => Math.sign(x) === sB) };
}

/** A column's name as the user reads it: "the pointer column", "the extended pinky 1 column". */
function columnWords(column: string): string {
  const extended = /^extended_(pinky|pointer)_(\d+)$/.exec(column);
  return `the ${extended ? `extended ${extended[1]} ${extended[2]}` : column} column`;
}

/** What a failed join says to the user: which two columns (or the thumb's rows) the plate could not join, on which
 * half; no file, no function, no count. */
function couldNotJoin(sockets: PlateSocket[], colA: number[], colB: number[], thumb: boolean): string {
  const cellOf = (c: number[]) => c.map((i) => sockets[i].matrixCell).find((m) => m !== undefined);
  const a = cellOf(colA), b = cellOf(colB);
  const half = a ? ` on the ${a.hand} half` : '';
  if (thumb || !a || !b) return `the plate could not join two rows of the thumb keys${half}`;
  return `the plate could not join ${columnWords(a.column)} to ${columnWords(b.column)}${half}`;
}

/**
 * Where a side of a join whose opening could not be walked (`tris`, everything built so far, or the chain attached) is
 * broken, read on the failure path only: its boundary's loops, the opening the loop that runs most along `chain`'s bodies
 * and every other loop a hole; or a vertex two boundary edges leave (a pinch). `keyIds`: the keys whose bodies stand on
 * the holes or the pinch, each once, in the sockets' order; `inJoin`: whether any of them is in the two chains
 * being joined. Null when the boundary is one clean loop (the failure is elsewhere in the join).
 */
function openingBreak(
  S: Soup, sockets: PlateSocket[], tris: number[], chain: number[], joined: ReadonlySet<number>,
): { keyIds: string[]; inJoin: boolean; pinch: boolean } | null {
  const next = new Map<number, number[]>();
  for (const [, [u, v]] of boundaryDirected(S, tris)) next.set(u, [...(next.get(u) ?? []), v]);
  const pinched = [...next].filter(([, vs]) => vs.length > 1).map(([u]) => u);
  const bodies = new Set<number>();
  if (pinched.length > 0) {
    for (const u of pinched) bodies.add(S.vBody[u]);
  } else {
    const loops: number[][] = [];
    const seen = new Set<number>();
    for (const start of next.keys()) {
      if (seen.has(start)) continue;
      const loop: number[] = [];
      for (let cur: number | undefined = start; cur !== undefined && !seen.has(cur); cur = next.get(cur)?.[0]) {
        seen.add(cur);
        loop.push(cur);
      }
      loops.push(loop);
    }
    if (loops.length < 2) return null;
    const inChain = new Set(chain);
    const along = (loop: number[]) => loop.filter((v) => inChain.has(S.vBody[v])).length;
    const opening = loops.reduce((m, l) => (along(l) > along(m) ? l : m));
    for (const loop of loops) if (loop !== opening) for (const v of loop) bodies.add(S.vBody[v]);
  }
  const named = [...bodies].filter((b) => b >= 0 && b < sockets.length).sort((a, b) => a - b);
  return {
    keyIds: [...new Set(named.map((b) => sockets[b].keyId))],
    inJoin: named.some((b) => joined.has(b)),
    pinch: pinched.length > 0,
  };
}

/** What a join that found its opening broken says to the user: the keys at the break, and the join only when the break
 * is in it (`couldNotJoin`'s words); the join's own words when the break cannot be placed. */
function brokenOpening(
  sockets: PlateSocket[], colA: number[], colB: number[], thumb: boolean,
  found: { keyIds: string[]; inJoin: boolean; pinch: boolean } | null,
): string {
  const join = couldNotJoin(sockets, colA, colB, thumb);
  if (found === null || found.keyIds.length === 0) return join;
  const hand = [...colA, ...colB].map((i) => sockets[i].matrixCell?.hand).find((h) => h !== undefined);
  const keys = found.keyIds.length === 1 ? found.keyIds[0]
    : `${found.keyIds.slice(0, -1).join(', ')} and ${found.keyIds[found.keyIds.length - 1]}`;
  const where = `the plate's surface is ${found.pinch ? 'pinched' : 'broken (a hole)'} at ${keys}`;
  return found.inJoin ? `${join}: ${where}` : `${where}${hand ? ` on the ${hand} half` : ''}`;
}

/** What a join with points of no position says to the user: which keys, how far apart their chains stand where
 * that can be read; no file, no function. A join is never refused for it: the zipper steps on and the plate draws. */
function unreadable(
  sockets: PlateSocket[], colA: number[], colB: number[], A: Chains, B: Chains, steps: number, S: Soup, thumb: boolean,
): string {
  let mm = Infinity;
  for (const p of A.top) for (const q of B.top) {
    const d = len3(sub(sv(S, p), sv(S, q)));
    if (d < mm) mm = d;
  }
  const keys = (c: number[]) => c.map((i) => sockets[i].keyId).join(' ');
  const apart = Number.isFinite(mm) ? `stand ${mm.toFixed(2)} mm apart` : 'stand where no gap can be read';
  return `${thumb ? 'the thumb keys' : 'the keys'} [${keys(colA)}] and [${keys(colB)}] ${apart}: the plate's web is pinched there; ${steps} step${steps === 1 ? '' : 's'} of the join had a point with no position and were stitched across`;
}

/** Zippers chain `colB` onto chain `colA` (socket indices in chain order) in soup `S`. A join that cannot close its
 * opening throws in plain words, the reason kept as the error's cause: where the opening is broken when it is
 * (`brokenOpening`, a `KeyNamedError` naming the keys there), else the two chains it could not join (`couldNotJoin`). */
export function joinColumns(
  S: Soup,
  sockets: PlateSocket[],
  colA: number[],
  colB: number[],
  opt: JoinOptions = {},
): JoinResult {
  const axis = opt.axis ?? 'x', rule = opt.rule ?? 'arc-length';
  const other = axis === 'x' ? 'y' : 'x';
  const oi = axis === 'x' ? 1 : 0;
  const log: string[] = [];
  // a chain's name: its column (a bar leads a Square the Top chain, so its last body names it)
  const colName = (c: number[]) => sockets[c[c.length - 1]].matrixCell?.column ?? sockets[c[c.length - 1]].keyId;
  const failed = (cause?: unknown) => new Error(couldNotJoin(sockets, colA, colB, opt.label !== undefined), cause === undefined ? undefined : { cause });
  const { sA, sB, unanimous } = chainSides(sockets, colA, colB, axis);
  if (!unanimous) {
    if (!opt.label) throw failed();
    log.push(`not every body sees the other row on one side; the majority side is the ribbon`);
  }
  const sideA = sA > 0 ? `+${axis}` : `-${axis}`;
  const sideB = sB > 0 ? `+${axis}` : `-${axis}`;
  const inA = new Set(colA), inB = new Set(colB);
  const loftOf = (ti: number, col: Set<number>) => {
    const t = S.T[ti];
    return S.triBody[ti] === -1 && t.every((v) => col.has(S.vBody[v]));
  };
  const removed = removeTris(S, (ti) => (inA.has(S.triBody[ti]) && S.tag[ti] === `side${sideA}`)
    || (loftOf(ti, inA) && S.tag[ti] === `loft${sideA}`)
    || (inB.has(S.triBody[ti]) && S.tag[ti] === `side${sideB}`)
    || (loftOf(ti, inB) && S.tag[ti] === `loft${sideB}`));
  // B is the chain being attached; A is everything built so far except B, so A's only boundary is the new opening
  const inPiece = opt.piece ? new Set(opt.piece) : null;
  const isB = inPiece
    ? (ti: number) => inPiece.has(S.triBody[ti]) || (S.triBody[ti] < 0 && S.T[ti].every((v) => inPiece.has(S.vBody[v])))
    : (ti: number) => inB.has(S.triBody[ti]) || loftOf(ti, inB);
  const trisOf = (which: 'A' | 'B') => liveTris(S, (ti) => (which === 'B') === isB(ti));
  const chains = (which: 'A' | 'B', first: number): Chains => {
    const loop = boundaryLoop(S, trisOf(which));
    const n = loop.length;
    const isTop = (v: number) => near(S.vLocal[v][2], 0);
    let k0 = -1;
    for (let k = 0; k < n; k++) if (!isTop(loop[k]) && isTop(loop[(k + 1) % n])) { k0 = k + 1; break; }
    const rot = [...loop.slice(k0), ...loop.slice(0, k0)];
    const top: number[] = [];
    const bot: number[] = [];
    for (const v of rot) (isTop(v) ? top : bot).push(v);
    bot.reverse();
    if (S.vBody[top[0]] !== first && S.vBody[top[top.length - 1]] === first) { top.reverse(); bot.reverse(); }
    if (S.vBody[top[0]] !== first || S.vBody[bot[0]] !== first) throw new Error('chain ends do not start at the first row');
    return { top, bot };
  };
  // A side whose opening cannot be walked throws where its boundary is broken (`openingBreak`), the keys there named.
  const walked = (which: 'A' | 'B', chain: number[]): Chains => {
    try {
      return chains(which, chain[0]);
    } catch (e) {
      const found = openingBreak(S, sockets, trisOf(which), chain, new Set([...colA, ...colB]));
      const words = brokenOpening(sockets, colA, colB, opt.label !== undefined, found);
      throw new KeyNamedError(words, found?.keyIds ?? [], { cause: e });
    }
  };
  const A = walked('A', colA), B = walked('B', colB);
  {
    const ends = (ch: number[]) => sub(sv(S, ch[ch.length - 1]), sv(S, ch[0]));
    if (dot(ends(A.top), ends(B.top)) < 0) { B.top.reverse(); B.bot.reverse(); log.push('chain B reversed to run with chain A'); }
  }

  // ---- the end closure cap: every overhanging end with `cap`, else an end overhanging by more than `capOverMm`
  const capOverMm = opt.capOverMm ?? Infinity;
  const capEnd = (end: 0 | 1): string | null => {
    const attempt = (P: Chains, Q: Chains, whichQ: 'A' | 'B', pName: string, qName: string): string | null => {
      const pTop = end === 0 ? P.top : [...P.top].reverse();
      const qTop = end === 0 ? Q.top : [...Q.top].reverse();
      const qBot = end === 0 ? Q.bot : [...Q.bot].reverse();
      const pe = pTop[0];
      const sock = sockets[S.vBody[pe]];
      const axL: Vec3 = other === 'y' ? [0, 1, 0] : [1, 0, 0];
      let n = v3(new THREE.Vector3(...axL).transformDirection(sock.worldMatrix));
      if (dot(n, sub(sv(S, pe), sv(S, pTop[1]))) < 0) n = [-n[0], -n[1], -n[2]];
      const sd = (v: number) => dot(n, sub(sv(S, v), sv(S, pe)));
      const overhang = sd(qTop[0]);
      if (overhang <= (opt.cap ? 1e-6 : end === 0 && opt.startUncapped ? Infinity : capOverMm)) return null;
      let k = 1;
      while (k < qTop.length && sd(qTop[k]) > 0) k++;
      if (k >= qTop.length) return null;
      const s0 = sd(qTop[k - 1]), s1 = sd(qTop[k]);
      const u = s0 / (s0 - s1);
      const sameBody = S.vBody[qTop[k - 1]] === S.vBody[qTop[k]];
      const edgeMm = len3(sub(sv(S, qTop[k]), sv(S, qTop[k - 1])));
      const inside = u > 0.02 && u < 0.98 && Math.min(u, 1 - u) * edgeMm >= (opt.capSnapMm ?? 0);
      let mTop: number, mBot: number, rest: number[], restB: number[], dropped: Set<number>, how: string, splitFace = false;
      if (sameBody && inside) {
        const body = S.vBody[qTop[k]];
        const la = S.vLocal[qTop[k - 1]], lb = S.vLocal[qTop[k]];
        if (S.vBody[qBot[k - 1]] !== body || S.vBody[qBot[k]] !== body) throw new Error('cap: the bottom chain does not match the top chain');
        const lt: Vec3 = [la[0] + (lb[0] - la[0]) * u, la[1] + (lb[1] - la[1]) * u, 0];
        const lbm: Vec3 = [lt[0], lt[1], -sockets[body].tpl.depth];
        // on a leaned edge (`sculptedPlate.lean.ts`) the new vertex takes its share of the two ends' push
        const addV = (l: Vec3, ends: [number, number]) => {
          const p0 = S.lean?.get(ends[0]), p1 = S.lean?.get(ends[1]);
          const p: Vec3 | null = p0 || p1 ? [0, 1, 2].map((k) => (p0?.[k] ?? 0) * (1 - u) + (p1?.[k] ?? 0) * u) as Vec3 : null;
          const w = new THREE.Vector3(...l);
          if (p) w.add(new THREE.Vector3(...p));
          w.applyMatrix4(sockets[body].worldMatrix);
          S.V.push(w.x, w.y, w.z);
          S.vBody.push(body);
          S.vLocal.push(l);
          if (p) (S.lean ??= new Map()).set(S.V.length / 3 - 1, p);
          return S.V.length / 3 - 1;
        };
        mTop = addV(lt, [qTop[k - 1], qTop[k]]);
        mBot = addV(lbm, [qBot[k - 1], qBot[k]]);
        splitEdge(S, qTop[k - 1], qTop[k], mTop);
        splitEdge(S, qBot[k - 1], qBot[k], mBot);
        rest = qTop.slice(k);
        restB = qBot.slice(k);
        dropped = new Set([...qTop.slice(0, k), ...qBot.slice(0, k)]);
        splitFace = true;
        how = `${sockets[body].keyId}'s ${other} edge split at local ${other} ${lt[oi].toFixed(2)} (u ${u.toFixed(2)})`;
      } else {
        const sk = u < 0.5 ? k - 1 : k;
        if (sk === 0) return null;
        mTop = qTop[sk];
        mBot = qBot[sk];
        rest = qTop.slice(sk + 1);
        restB = qBot.slice(sk + 1);
        dropped = new Set([...qTop.slice(0, sk + 1), ...qBot.slice(0, sk + 1)]);
        how = `snapped to ${sockets[S.vBody[mTop]].keyId}'s corner (${sameBody ? `u ${u.toFixed(2)}` : 'the crossing is in a loft gap'})`;
      }
      const restored = restoreTris(S, (ti) => S.T[ti].every((v) => dropped.has(v)));
      let capSide = 0;
      if (splitFace) {
        const q0 = qTop[k - 1], b0 = qBot[k - 1];
        const fi = S.tag.findIndex((_, ti) => !isLive(S, ti) && S.T[ti].includes(q0) && S.T[ti].includes(qTop[k]));
        const fTag = fi >= 0 ? S.tag[fi].slice(8) : `side${whichQ === 'A' ? sideA : sideB}`;
        const bdQ = boundaryDirected(S, trisOf(whichQ));
        for (const t of [[q0, mTop, mBot] as CTri, [q0, mBot, b0] as CTri]) {
          const o = orientAgainst(t, bdQ);
          S.T.push(o);
          S.tag.push(fTag);
          S.triBody.push(S.vBody[mTop]);
          capSide++;
        }
      }
      const newTop = [mTop, ...rest], newBot = [mBot, ...restB];
      Q.top = end === 0 ? newTop : newTop.reverse();
      Q.bot = end === 0 ? newBot : newBot.reverse();
      return `cap at the ${end === 0 ? 'start' : 'end'}: ${qName} overhangs ${pName} by ${overhang.toFixed(1)} mm, ${how}; ${restored} ribbon triangles restored, ${capSide} face triangles re-added`;
    };
    return attempt(A, B, 'B', 'A', 'B') ?? attempt(B, A, 'A', 'B', 'A');
  };
  const caps: string[] = [];
  if (opt.cap || opt.capOverMm !== undefined) for (const end of [0, 1] as const) { const r = capEnd(end); if (r) caps.push(r); }

  // ---- the zipper
  const arc = (ch: number[]) => {
    const f = [0];
    for (let i = 1; i < ch.length; i++) f.push(f[i - 1] + len3(sub(sv(S, ch[i]), sv(S, ch[i - 1]))));
    const L = f[f.length - 1];
    return { f: f.map((x) => x / L), L };
  };
  const bdA = boundaryDirected(S, trisOf('A'));
  const bdB = boundaryDirected(S, trisOf('B'));
  let tris = 0;
  let stretch = 0;
  let unread = 0;
  const zipper = (P: number[], Q: number[]) => {
    const fp = arc(P), fq = arc(Q);
    let i = 0, j = 0;
    while (i < P.length - 1 || j < Q.length - 1) {
      // a spent chain never decides, and a distance or an arc fraction that is not a number (a point with no position)
      // never stalls the walk: the other chain advances, so every step spends one point of one chain
      const pLeft = i < P.length - 1, qLeft = j < Q.length - 1;
      let advanceP: boolean;
      if (!qLeft) advanceP = true;
      else if (!pLeft) advanceP = false;
      else {
        const dP = rule === 'shortest' ? len3(sub(sv(S, P[i + 1]), sv(S, Q[j]))) : fp.f[i + 1];
        const dQ = rule === 'shortest' ? len3(sub(sv(S, P[i]), sv(S, Q[j + 1]))) : fq.f[j + 1];
        if (Number.isNaN(dP) || Number.isNaN(dQ)) unread++;
        advanceP = dP <= dQ;
      }
      const t: CTri = advanceP ? [P[i], P[i + 1], Q[j]] : [P[i], Q[j + 1], Q[j]];
      const cross = len3(sub(sv(S, P[i]), sv(S, Q[j])));
      if (cross > stretch) stretch = cross;
      if (advanceP) i++; else j++;
      const o = orientAgainst(orientAgainst(t, bdA), bdB);
      S.T.push(o);
      S.tag.push(near(S.vLocal[P[0]][2], 0) ? 'joinTop' : 'joinBottom');
      S.triBody.push(-2);
      tris++;
    }
    return { lp: fp.L, lq: fq.L };
  };
  const lt = zipper(A.top, B.top);
  const lb = zipper(A.bot, B.bot);
  const endQuad = (ta: number, ba: number, bb: number, tb: number) => {
    for (const t of [[ta, ba, bb] as CTri, [ta, bb, tb] as CTri]) {
      const o = orientAgainst(orientAgainst(t, bdA), bdB);
      S.T.push(o);
      S.tag.push('joinEnd');
      S.triBody.push(-2);
      tris++;
    }
  };
  endQuad(A.top[0], A.bot[0], B.bot[0], B.top[0]);
  endQuad(A.top[A.top.length - 1], A.bot[A.bot.length - 1], B.bot[B.bot.length - 1], B.top[B.top.length - 1]);
  const nm = (c: number[]) => (opt.label ? `[${c.map((i) => sockets[i].keyId).join(' ')}]` : colName(c));
  const label = opt.label ?? `${colName(colA)}->${colName(colB)}`;
  const line = `join ${label} (${rule}${opt.cap ? ', capped' : caps.length ? `, capped past ${capOverMm} mm` : ''}): ribbons ${sideA} of ${nm(colA)} and ${sideB} of ${nm(colB)}, ${removed} tris removed;${log.length ? ` ${log.join('; ')};` : ''}${caps.length ? ` ${caps.join('; ')};` : ''} top chains ${A.top.length} pts / ${lt.lp.toFixed(1)} mm vs ${B.top.length} pts / ${lt.lq.toFixed(1)} mm, bottom ${A.bot.length} / ${lb.lp.toFixed(1)} vs ${B.bot.length} / ${lb.lq.toFixed(1)}; ${tris} join tris; longest cross edge ${stretch.toFixed(1)} mm`;
  return { log: line, warnings: unread ? [unreadable(sockets, colA, colB, A, B, unread, S, opt.label !== undefined)] : [] };
}
