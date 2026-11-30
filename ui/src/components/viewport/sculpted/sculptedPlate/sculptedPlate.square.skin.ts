/**
 * sculptedPlate.square.skin.ts -- Square the Top's skin (`sculptedPlate.square.ts`): one group's rows laid in the matrix
 * soup once its columns are zipped and before it is stitched to another group.
 *
 * THE CHAINS: the group's top face's far arc between its two outer far top corners (the top chain) and its bottom face's
 * (the bottom chain). The faces between them (the far rim: the top sockets' far faces, the zippers' far ends, a step's
 * side) go. The chains are the front face its pairs were judged on, vertex for vertex, or the build stops.
 *
 * THE ROWS (`sculptedPlate.square.rows.ts`): the bar's near face goes, and so do the four side faces of each band the
 * group takes as a row; the bar's top and bottom are laid again over its near edges' places, a band's top and foot over
 * its near edges' places (each triangulated in its own plane). The bar row: its vertices (the chain's, and each band's
 * outline toward the bar) to their places on the bar's near edges, the top corners to the top edge and the bottom
 * corners to the bottom edge, by the footer's mapping (`barPlaces`, `sculptedWalls.footer.ts` `footerEnds`: each point
 * pushed out in plan along its two edges' outward normals' bisector by the bar's depth, its place the pushed point's
 * place along the edge, the row's ends the edge's ends, a crowded run spread by arc length; a band's far corners are
 * not pushed, `farBandCorners`). Each under row: its run of
 * the chain to its places on the band's near edges, the same way. One quad per row segment, split on its shorter
 * diagonal, wound against the face its places lie on. Each place is pushed by its pair as judged (`RowPushes`): the bar's
 * in along its near side, a band's out along its near side; the vertices and the bar's two end places (its near end
 * corners) took theirs in the plate's lean.
 *
 * THE ENDS: at a free end (no group's bar stitched to it) the bar's two bottom corners (near and far) slide along it by
 * one amount until the face closing that end (the bar row's end vertex's top and bottom corners and the bar's near top
 * and bottom end corners) lies flat (`endSlide`); its top edge stays, and the bar's end stays one flat face, tilted. A
 * stitched end is not slid: the slide would take back the lean the step between the two bars took (its x pairs,
 * `barLeanPairs`), and the strip the zipper lays across the step would thin. One quad closes the end; where a band
 * stands past the end's column corner a second runs from the column corner to the band's near corner, so the skin's end
 * runs column corner, band's near corner, bar's end. An end the next group's bar is stitched to is a ribbon the zipper
 * takes (`loft+x` / `loft-x`, by the column corner's side in its socket), the band with the column and the bar; an open
 * end closes the plate (`joinEnd`).
 *
 * THE SKIN AS BUILT (`barSkinReadings`): once the plate's matrix is skinned and stitched, every bar's skin and every
 * step's read whole, the true gap between its sheets; the bar is told of it, and plate:check prints the same reading.
 *
 * Pure: the soup is edited in place, nothing else. Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec3 } from 'manifold-3d';
import type { CTri, PlateSocket, Soup } from './sculptedPlate.types';
import { boundaryDirected, cross, isLive, liveTris, near, removeTris, sub, sv, len3 } from './sculptedPlate.soup';
import { endSlide, sheetsGap, type Tri3 } from './sculptedPlate.square.measure';
import { barPlaces, farArc } from './sculptedPlate.square.chain';
import { bandLocal, bandNormal, farBandCorners, type BandCorner, type RowNode } from './sculptedPlate.square.rows';
import { axisOf, f2, p1, v3, type BarEnd, type BarGroup } from './sculptedPlate.square';
import { KeyNamedError } from '../../validation/keyNamedError';
import type { SquareBarName } from '@/types/keyboardTypes.sculptedEdits';
import type { CautionFigure, LineFix } from '../../validation/types';
import { webReadsShort } from '../../validation/clearanceReading';
import { SOCKET_WEB_MIN_MM } from '../../shell/socketSolid/socketSolid.webMin';

/** The face tags of the plate's top and bottom (`sculptedPlate.soup.ts` `soupTopOutline`). */
const TOP_TAGS = new Set(['top', 'loftTop', 'joinTop']);
const BOTTOM_TAGS = new Set(['bottom', 'loftBottom', 'joinBottom']);
/** A box's side faces. */
const SIDE_TAGS = new Set(['side+x', 'side-x', 'side+y', 'side-y']);

/**
 * The skin (see the header) of group `sq` in the matrix soup `S` (beyond is `sgn` y). Throws when the chains are not
 * the front face its pairs were judged on, a row's places do not run one way, or the result is not closed. Returns the
 * log line, the bands taken as rows (indices among `sockets`) and a line per band of the group's the skin does not take
 * (the bars could not take it in: it stands under the skin).
 */
export function skinToTheBar(S: Soup, sockets: PlateSocket[], sq: BarGroup, sgn: number): { line: string; taken: number[]; refused: { body: number; line: string }[] } {
  const { barI, rows } = sq;
  const bar = sockets[barI];
  const cornerV = (body: number, l: Vec3): number => {
    const li = sockets[body].tpl.localV.findIndex((q) => near(q[0], l[0]) && near(q[1], l[1]) && near(q[2], l[2]));
    if (li < 0) throw new KeyNamedError(`square the top: ${sockets[body].keyId} has no corner at local ${p1(l)}`, [sockets[body].keyId]);
    return S.base[body] + li;
  };
  const endV = (e: BarEnd, top: boolean): number => {
    const s = sockets[e.body];
    return cornerV(e.body, [e.sx * s.tpl.halfX, s.tpl.halfY, top ? 0 : -s.tpl.depth]);
  };
  const ours = new Set([barI, ...sq.rowBands]);
  const notOurs = (ti: number): boolean => !ours.has(S.triBody[ti]);
  const top = farArc(S, liveTris(S, (ti) => notOurs(ti) && TOP_TAGS.has(S.tag[ti])), endV(sq.ends[0], true), endV(sq.ends[1], true), sgn, 'top');
  const bot = farArc(S, liveTris(S, (ti) => notOurs(ti) && BOTTOM_TAGS.has(S.tag[ti])), endV(sq.ends[0], false), endV(sq.ends[1], false), sgn, 'bottom');
  const local = (v: number): Vec3 => S.vLocal[v];
  const chainOk = top.length === sq.chain.length && top.every((v, i) => S.vBody[v] === sq.chain[i].body && Math.sign(local(v)[0]) === sq.chain[i].sx
    && S.vBody[bot[i]] === sq.chain[i].body && Math.sign(local(bot[i])[0]) === sq.chain[i].sx);
  if (!chainOk) {
    throw new KeyNamedError(
      `square the top: ${bar.keyId}'s front face as built (${top.map((v) => `${sockets[S.vBody[v]]?.keyId ?? '-'} ${local(v)[0] > 0 ? '+' : '-'}x`).join(', ')}) is not the one its pairs were judged on (${sq.chain.map((f) => `${sockets[f.body].keyId} ${f.sx > 0 ? '+' : '-'}x`).join(', ')})`,
      [bar.keyId, ...top.flatMap((v) => sockets[S.vBody[v]]?.keyId ?? []), ...sq.chain.map((f) => sockets[f.body].keyId)],
    );
  }

  // ---- the far rim: every side face whose corners are all on the two chains
  const onChains = new Set([...top, ...bot]);
  const rim = removeTris(S, (ti) => notOurs(ti) && !TOP_TAGS.has(S.tag[ti]) && !BOTTOM_TAGS.has(S.tag[ti]) && S.T[ti].every((v) => onChains.has(v)));

  // ---- the rows' vertices: the chains' and the bands' corners
  const { F, unders, sides } = rows;
  const bandBody = (k: number): number => sq.rowBands[k];
  const bandV = (k: number, c: BandCorner, head: boolean): number => cornerV(bandBody(k), bandLocal(sockets[bandBody(k)], sides[k], c, head));
  const nodeV = (nd: RowNode, head: boolean): number => ('top' in nd ? (head ? top[nd.top] : bot[nd.top]) : bandV(nd.band, nd.c, head));
  const Ft = F.map((nd) => nodeV(nd, true)), Fb = F.map((nd) => nodeV(nd, false));

  // ---- the bar's corners
  const { halfX: hx, halfY: hy, depth } = bar.tpl;
  const lxA = sq.aSide * hx, lxB = -sq.aSide * hx;
  const nearTop = [cornerV(barI, [lxA, -hy, 0]), cornerV(barI, [lxB, -hy, 0])];
  const nearBot = [cornerV(barI, [lxA, -hy, -depth]), cornerV(barI, [lxB, -hy, -depth])];
  const farTop = [cornerV(barI, [lxA, hy, 0]), cornerV(barI, [lxB, hy, 0])];
  const farBot = [cornerV(barI, [lxA, hy, -depth]), cornerV(barI, [lxB, hy, -depth])];
  // ---- the bar's ends tilted to the bar row's end vertices (`endSlide`), before the places, which lay the near bottom
  //      edge between its slid ends. The slide is kept with the corner's lean push (`Soup.lean`, in the bar's frame), so
  //      a vertex the zipper's cap inserts on a slid edge stays on it.
  const ex = v3(axisOf(bar.worldMatrix, 0));
  const slid = ([0, 1] as const).map((end) => {
    const k = end === 0 ? 0 : F.length - 1;
    // a stitched end is not slid: the slide would take back the lean the step between the two bars took
    const d = sq.zipped[end] ? 0 : endSlide(sv(S, Ft[k]), sv(S, Fb[k]), sv(S, nearTop[end]), sv(S, nearBot[end]), ex);
    if (d === null) {
      throw new KeyNamedError(
        `square the top: ${bar.keyId}'s end at ${sockets[sq.ends[end].body].keyId} cannot be tilted to its corner: the plane through the corner edge and the bar's top end corner runs along the bar`,
        [bar.keyId, sockets[sq.ends[end].body].keyId],
      );
    }
    for (const v of [nearBot[end], farBot[end]]) {
      for (let c = 0; c < 3; c++) S.V[3 * v + c] += d * ex[c];
      const p = S.lean?.get(v);
      (S.lean ??= new Map()).set(v, [(p?.[0] ?? 0) + d, p?.[1] ?? 0, p?.[2] ?? 0]);
    }
    // outward: away from the bar's other end
    return { key: sockets[sq.ends[end].body].keyId, out: d * Math.sign(end === 0 ? lxA : lxB) };
  });
  const botLength = 2 * hx + slid[0].out + slid[1].out;
  if (!(botLength > 0)) {
    throw new KeyNamedError(`square the top: ${bar.keyId}'s ends tilted to the columns' corners turn its bottom over: its bottom edge ${f2(botLength)} mm long (${slid.map((s) => `${f2(s.out)} mm at ${s.key}`).join(', ')})`, [bar.keyId]);
  }

  // ---- the places: a row mapped onto an edge of `body` between that edge's two end corners as they stand (`placesOn`
  //      alike), each new place on the edge in `body`'s template too
  const reach = 2 * hy;
  const placesOf = (chain: number[], ends: number[], body: number, straight?: readonly boolean[]): { verts: number[]; crowded: number } => {
    const a = sv(S, ends[0]), b = sv(S, ends[1]);
    const span = Math.abs(b[0] - a[0]);
    const { s, crowded } = barPlaces(chain.map((v) => sv(S, v)), a[0], Math.sign(b[0] - a[0]) || 1, span, sgn, reach, straight);
    const la = S.vLocal[ends[0]], lb = S.vLocal[ends[1]];
    const verts = s.map((x, i) => {
      if (i === 0) return ends[0];
      if (i === s.length - 1) return ends[1];
      const u = span > 0 ? x / span : 0;
      S.V.push(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
      S.vBody.push(body);
      S.vLocal.push([la[0] + (lb[0] - la[0]) * u, la[1] + (lb[1] - la[1]) * u, la[2] + (lb[2] - la[2]) * u]);
      return S.V.length / 3 - 1;
    });
    return { verts, crowded };
  };
  const moveBy = (v: number, d: Vec3, L: number): void => { for (let c = 0; c < 3; c++) S.V[3 * v + c] += L * d[c]; };
  // a band's far corners map straight beyond themselves, as the search laid them (`farBandCorners`)
  const straight = farBandCorners(F);
  const P = placesOf(Ft, nearTop, barI, straight), Q = placesOf(Fb, nearBot, barI, straight);
  // the bar's places pushed in along its near side by their pairs; the two end places are the bar's near end corners,
  // which the plate's lean pushed (`frontPushes`), so the step between two bars is read with them
  const barIn = v3(axisOf(bar.worldMatrix, 1).negate());
  sq.pushes.bar.forEach((h, j) => {
    if (j === 0 || j === F.length - 1) return;
    if (h.head > 0) moveBy(P.verts[j], barIn, h.head);
    if (h.foot > 0) moveBy(Q.verts[j], barIn, h.foot);
  });
  // each under row's places on its band's near edges, pushed out along the band's near side by their pairs
  const under = unders.map((u, r) => {
    const run = Array.from({ length: u.to - u.from + 1 }, (_, j) => u.from + j);
    const body = bandBody(u.band), out = bandNormal(sockets[body], sides[u.band].across, sides[u.band].near);
    const t = run.map((i) => top[i]), b = run.map((i) => bot[i]);
    const U = placesOf(t, [bandV(u.band, 'nl', true), bandV(u.band, 'nr', true)], body);
    const W = placesOf(b, [bandV(u.band, 'nl', false), bandV(u.band, 'nr', false)], body);
    sq.pushes.under[r].forEach((h, j) => {
      if (j === 0 || j === run.length - 1) return;
      if (h.head > 0) moveBy(U.verts[j], out, h.head);
      if (h.foot > 0) moveBy(W.verts[j], out, h.foot);
    });
    return { band: u.band, t, b, U, W };
  });

  // ---- the faces laid again: the bar's near face and each band's sides go; the bar's top and bottom over its places,
  //      each band's top and foot over its near edge's places, each triangulated in its own plane, facing up or down
  removeTris(S, (ti) => (S.triBody[ti] === barI && (S.tag[ti] === 'top' || S.tag[ti] === 'bottom' || S.tag[ti] === 'side-y'))
    || (sq.rowBands.includes(S.triBody[ti]) && (SIDE_TAGS.has(S.tag[ti]) || S.tag[ti] === 'top' || S.tag[ti] === 'bottom')));
  const add = (t: CTri, tag: string, body: number): void => { S.T.push(t); S.tag.push(tag); S.triBody.push(body); };
  const lay = (ring: number[], body: number, up: boolean, tag: string): void => {
    const inv = sockets[body].worldMatrix.clone().invert();
    const flat = ring.map((v) => { const l = new THREE.Vector3(...sv(S, v)).applyMatrix4(inv); return new THREE.Vector2(l.x, l.y); });
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, [])) {
      const t: CTri = [ring[a], ring[b], ring[c]];
      const nz = cross(sub(sv(S, t[1]), sv(S, t[0])), sub(sv(S, t[2]), sv(S, t[0])))[2];
      add((nz > 0) === up ? t : [t[0], t[2], t[1]], tag, body);
    }
  };
  lay([farTop[0], ...P.verts, farTop[1]], barI, true, 'top');
  lay([farBot[0], ...Q.verts, farBot[1]], barI, false, 'bottom');
  for (const u of under) {
    lay([...u.U.verts, bandV(u.band, 'fr', true), bandV(u.band, 'fl', true)], bandBody(u.band), true, 'top');
    lay([...u.W.verts, bandV(u.band, 'fr', false), bandV(u.band, 'fl', false)], bandBody(u.band), false, 'bottom');
  }

  // ---- the rows: each chain to its places, a quad per segment on its shorter diagonal, wound against the face its
  //      places lie on
  const bd = boundaryDirected(S, liveTris(S, () => true));
  const way = (u: number, v: number): boolean => {
    if (bd.has(`${u}>${v}`)) return true;
    if (bd.has(`${v}>${u}`)) return false;
    throw new KeyNamedError(`square the top: ${bar.keyId}'s skin finds no open edge ${p1(sv(S, u))} to ${p1(sv(S, v))}`, [bar.keyId]);
  };
  const sheet = (chain: number[], row: number[], tag: string): void => {
    const flip = !way(row[0], row[1]);
    for (let i = 0; i + 1 < chain.length; i++) {
      if (!way(row[i], row[i + 1]) !== flip) throw new KeyNamedError(`square the top: ${bar.keyId}'s places do not run one way at ${p1(sv(S, row[i]))}`, [bar.keyId]);
      const [t0, t1, q1, q0] = [chain[i], chain[i + 1], row[i + 1], row[i]];
      const short = len3(sub(sv(S, t0), sv(S, q1))) <= len3(sub(sv(S, t1), sv(S, q0)));
      for (const t of (short ? [[t0, t1, q1], [t0, q1, q0]] : [[t0, t1, q0], [t1, q1, q0]]) as CTri[]) add(flip ? [t[0], t[2], t[1]] : t, tag, -2);
    }
  };
  sheet(Ft, P.verts, 'joinTop');
  sheet(Fb, Q.verts, 'joinBottom');
  for (const u of under) {
    sheet(u.t, u.U.verts, 'joinTop');
    sheet(u.b, u.W.verts, 'joinBottom');
  }
  // the ends: a quad from the bar row's end vertex to the bar's end corners; where a band stands past the end's column
  // corner, one more from the column corner to the band's near corner. A stitched end is a ribbon the zipper takes, an
  // open end closes the plate.
  const quad = (t: number, b: number, q: number, p: number, flip: boolean, end: 0 | 1): void => {
    const tag = sq.zipped[end] ? `loft${sq.ends[end].sx > 0 ? '+' : '-'}x` : 'joinEnd';
    for (const tri of [[t, b, q], [t, q, p]] as CTri[]) add(flip ? [tri[0], tri[2], tri[1]] : tri, tag, sq.zipped[end] ? -1 : -2);
  };
  const ends = ([0, 1] as const).map((end) => {
    const k = end === 0 ? 0 : F.length - 1, c = end === 0 ? 0 : top.length - 1;
    const [pe, qe] = [P.verts[k], Q.verts[k]];
    if ('top' in F[k]) { quad(Ft[k], Fb[k], qe, pe, way(Ft[k], Fb[k]), end); return null; }
    quad(top[c], bot[c], Fb[k], Ft[k], way(top[c], bot[c]), end);
    quad(Ft[k], Fb[k], qe, pe, way(qe, pe), end);
    return sockets[bandBody(F[k].band)].keyId;
  });

  // ---- closed: every live directed edge once, its reverse once
  const dirs = new Map<string, number>();
  for (let ti = 0; ti < S.T.length; ti++) {
    if (!isLive(S, ti)) continue;
    const t = S.T[ti];
    for (let e = 0; e < 3; e++) { const k = `${t[e]}>${t[(e + 1) % 3]}`; dirs.set(k, (dirs.get(k) ?? 0) + 1); }
  }
  for (const [k, c] of dirs) {
    const [u, v] = k.split('>').map(Number);
    if (c !== 1 || dirs.get(`${v}>${u}`) !== 1) throw new Error(`square the top: the skinned plate is not closed at the edge ${p1(sv(S, u))} to ${p1(sv(S, v))} (${c} one way, ${dirs.get(`${v}>${u}`) ?? 0} back)`);
  }

  const least = sq.pairs.reduce((m, p, i) => (p.webMm < sq.pairs[m].webMm ? i : m), 0);
  const refused = sq.bands.filter((b) => !sq.rowBands.includes(b)).map((body) => ({
    body, line: `square the top: ${sockets[body].keyId} stands under ${bar.keyId}'s skin, its opening cut down through it: the bars could not take it in`,
  }));
  const line = `square the top: ${bar.keyId}'s skin, the bar row ${F.length} vertices to ${P.verts.length} places (${P.crowded} crowded, spread), ${Q.crowded} crowded on its bottom edge`
    + `${under.length ? `; ${under.map((u) => `${sockets[bandBody(u.band)].keyId}'s row ${u.t.length} vertices to its near edge (${u.U.crowded} crowded)`).join(', ')}` : ''}; `
    + `its ends' bottom corners slid along it: ${slid.map((s) => `${f2(Math.abs(s.out))} mm ${s.out < 0 ? 'inward' : 'outward'} at ${s.key}`).join(', ')}`
    + `${ends.some((e) => e) ? `; its ends along the bands: ${ends.map((e, k) => (e ? `${k === 0 ? 'first' : 'last'} end column corner, ${e}'s near corner, the bar's end` : null)).filter((x) => x).join(', ')}` : ''}; `
    + `${rim} far rim triangles removed; its pairs' least web as predicted ${f2(sq.pairs[least].webMm)} mm (${sq.pairs[least].name})`;
  return { line, taken: [...sq.rowBands], refused };
}

/** A skin of the bars as built, read: its name (a bar's key id, or the step between two bars), the bars it names, and
 * the least true gap between its top and bottom sheets (`sheetsGap`) and where, in the frame the plate is built in. */
export interface BarSkinReading { name: string; keyIds: string[]; bars: SquareBarName[]; mm: number; at: Vec3 }

/**
 * THE SKIN AS BUILT, the bar's one word on it and plate:check's: on the matrix soup `S` once every group is skinned and
 * stitched, each group's own skin (the join triangles whose corners are all on its bar, its top sockets and the bands it
 * takes as rows) and each step between groups (the join triangles with corners on two groups', none off them), each
 * read whole by `sheetsGap`. Two bars stitched at a step are one solid, as if the one went on into the other: THE STEP'S
 * STRIP, which the zipper lays from the two bars' facing ends on to their outer columns' far corners (the side chains it
 * zips start at the bars: far end, near end, column corner), is every step triangle with a corner on a bar, and none of
 * it is read: a reading across the bars' meeting is no skin. The step reads the rest, the plate between the two outer
 * columns' top keys, whose corners are all on those keys.
 */
export function barSkinReadings(S: Soup, groups: readonly BarGroup[]): BarSkinReading[] {
  const ownOf = groups.map((grp) => new Set([grp.barI, ...grp.tops, ...grp.rowBands]));
  const bars = new Set(groups.map((grp) => grp.barI));
  const groupsOf = (ti: number): number[] => [...new Set(S.T[ti].map((v) => ownOf.findIndex((o) => o.has(S.vBody[v]))))].sort((a, b) => a - b);
  const joins = liveTris(S, (ti) => S.triBody[ti] === -2 && (S.tag[ti] === 'joinTop' || S.tag[ti] === 'joinBottom'));
  // every bar's own skin listed, its sheets empty until read (a bar with none reads Infinity, `sheetsGap`)
  const skins = new Map<string, { gs: number[]; top: Tri3[]; bot: Tri3[] }>(groups.map((_, gi) => [String(gi), { gs: [gi], top: [], bot: [] }]));
  for (const ti of joins) {
    const gs = groupsOf(ti);
    if (gs.includes(-1) || (gs.length > 1 && S.T[ti].some((v) => bars.has(S.vBody[v])))) continue;
    const key = gs.join('|');
    const sk = skins.get(key) ?? skins.set(key, { gs, top: [], bot: [] }).get(key)!;
    (S.tag[ti] === 'joinTop' ? sk.top : sk.bot).push(S.T[ti].map((v) => sv(S, v)) as Tri3);
  }
  // the groups' own skins first, in column order, then the steps
  return [...skins.values()].sort((p, q) => p.gs.length - q.gs.length || p.gs[0] - q.gs[0]).map((sk) => {
    const keyIds = sk.gs.map((gi) => groups[gi].bar.keyId);
    return { name: keyIds.length === 1 ? keyIds[0] : `the step between ${keyIds.join(' and ')}`, keyIds, bars: sk.gs.map((gi) => groups[gi].barName), ...sheetsGap(sk.top, sk.bot) };
  });
}

/** The bar's line for each skin as built under the web minimum (`webReadsShort`), with the bars it names, the
 * thickness an acceptance holds it at and, on a skin of one bar, the Ease the bar for it (`LineFix` `ease_bar`); the step
 * between two bars has none, no one bar being its own. */
export function barSkinShortLines(readings: readonly BarSkinReading[]): { message: string; keyIds: string[]; figure: CautionFigure; fix: LineFix | null }[] {
  return readings.filter((r) => webReadsShort(r.mm)).map((r) => ({
    message: `square the top: the skin of ${r.name} as built is ${f2(r.mm)} mm thick at ${p1(r.at)}, under the web minimum ${f2(SOCKET_WEB_MIN_MM)} mm (the least true gap between its top and bottom sheets)`,
    keyIds: r.keyIds,
    figure: { mm: r.mm, worseWhen: 'less' as const },
    fix: r.bars.length === 1 ? { kind: 'ease_bar' as const, bar: r.bars[0] } : null,
  }));
}
