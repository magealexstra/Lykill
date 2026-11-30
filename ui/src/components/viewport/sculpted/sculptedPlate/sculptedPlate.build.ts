/**
 * sculptedPlate.build.ts -- the plate pipeline: sockets in; one mesh, the perimeter loop and
 * per-face kind tags out.
 *
 * THE plate's path: the canonical matrix, the block from the map, plan-and-lift with
 * the block and the `web` keys, the union, the notch fill. The placed
 * bodies lean where two neighbours' web would be thin (`sculptedPlate.lean.ts`) before the
 * lofts and the joins, the matrix's and the thumb block's alike. The pieces the web ties together (the matrix, the
 * block, each lone piece) lean the sides their web meets toward each other: the pieces are placed and leaned by their
 * own pairs, lofted, and the plan drawn on them once; the joins are judged on that plan's web (`judgeJoins`); the
 * pieces are placed again with the joins' pushes and lofted, and the plate is built on the same plan triangles, drawn
 * again once only where the lean breaks one (`planOnTriangles`). No second lean. Either plan holds no sliver, web or
 * fill, along one outer side of one run (a matrix column, a thumb row, a lone piece; `runSliverMm`, the sides from
 * `outerRunSides`): the drawn plan peels one, the kept plan drops one the lean thins.
 * Pure: no store, no React, no viewport. Every Manifold handle made here is disposed here
 * (`outline2d.disposeAll`); the result is plain data.
 *
 * A "NEITHER" SOCKET (a part set in the faceplate, a key in no column and no thumb row) standing above the keys is taken
 * in by Square the Top's bars, a body of the matrix (`placeTheBars`). Any other is a lone piece as a key is: its box's
 * faces its own however it is turned, it leans toward every body its web meets, and it gives the plan its four top
 * corners as leaned. The plan reads top vertices only.
 *
 * Per-face kinds survive the Manifold calls without changing them: an output triangle whose three
 * vertices are an input triangle's (same float32 positions) takes that triangle's kind; one that
 * Manifold split or simplified takes the kind of the input triangle its centroid lies on; failing
 * both, the kind of the input face its `faceID` names (for a mesh built without `faceID`, one
 * triangle of its coplanar group, which may carry a coplanar neighbour's kind). `faceID` is never supplied:
 * supplying it stops Manifold merging coplanar triangles and the plate grows from 2504 to 2672
 * triangles.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d';
import { disposeAll } from '../../shell/outline2d';
import { copyArrays, solidFromArrays } from '../../manifold';
import { checkSoupEdges } from '../../shell/shellChecks';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { matrixColumns, perimeterNotches, thumbRule } from './sculptedPlate.map';
import { plateSockets, type SocketPlaceholderBoard } from './sculptedPlate.band';
import { loftPair } from './sculptedPlate.loft';
import { leanShortLines, leanSockets, matrixLeanPairs, type LeanPairRecord, type PlateLean, type SidePush } from './sculptedPlate.lean';
import { chainSides, COLUMN_CAP_OVERHANG_MM, joinColumns } from './sculptedPlate.zipper';
import { fillNotches, planAfterFill } from './sculptedPlate.notch';
import { inColumnFrame, near, placeBodies, removeTris, soupToMesh } from './sculptedPlate.soup';
import { handTentOf, plateTurn, tentTurns, turnSocket } from './sculptedPlate.tent';
import { placeTheBars, type SquareTop } from './sculptedPlate.square';
import { cutUnderBands } from './sculptedPlate.square.parts';
import { attachGroups, kindOfTag, kindSource, kindsFromRuns, type KindSource } from './sculptedPlate.kinds';
import {
  buildPlan,
  loftBlockSoup,
  placeBlockSoup,
  planPoints,
  soupParticipant,
  standsOverSocket,
  unionPlate,
  webParticipants,
} from './sculptedPlate.thumb';
import {
  DEFAULT_SCULPTED_PLATE_PARAMS,
  type CTri,
  type MatrixColumn,
  type Notch,
  type NotchMap,
  type NotchWalk,
  type P2,
  type Participant,
  type PerimeterPoint,
  type Plan,
  type PlateFaceKind,
  type PlateSocket,
  type SocketBox,
  type SculptedPlateMesh,
  type SculptedPlateParams,
  type SquareTopOptions,
  type Soup,
  type ThumbPlan,
} from './sculptedPlate.types';
import { buildWebHulls } from './sculptedPlate.webHull';
import { judgeJoins, joinLeanLog, joinShortLines, joinSideKey, type JoinPiece } from './sculptedPlate.joinLean';
import type { CautionFigure, LineFix } from '../../validation/types';
import { runSliverMm, RUN_SLIVER_MM, dropKeepingOneLoop } from './sculptedPlate.planMend';
import { barLeanPairs, frontPushes } from './sculptedPlate.square.lean';
import { barSkinReadings, barSkinShortLines, skinToTheBar, type BarSkinReading } from './sculptedPlate.square.skin';

interface SculptedPlateInput {
  mf: ManifoldToplevel;
  /** What each socket's placeholder, its scanned band, is resolved against (`sculptedPlate.band.ts`). */
  board: SocketPlaceholderBoard;
  /** Every socket of the half, matrix, thumbs and "neither" sockets, in the board's node order. */
  sockets: SocketCriticalPoints3D[];
  /** The user's notch toggles; entries replace the rule's verdict. */
  notchMap: NotchMap;
  /** Square the Top (`sculptedPlate.square.ts`): a bar section per finger group beyond its columns,
   * as close as the mesh allows, one bar at easing 1. The caller sets it only on a board the well pose curves, never a
   * generator board. Null: off. */
  squareTop: SquareTopOptions | null;
}

export interface SculptedPlateResult {
  mesh: SculptedPlateMesh;
  /** One kind per triangle of `mesh.triVerts`. */
  kinds: PlateFaceKind[];
  /** The plan's boundary walk, CCW, with each filled notch's run collapsed to its one edge. */
  perimeter: PerimeterPoint[];
  thumb: ThumbPlan;
  notches: NotchWalk;
  plan: Plan;
  /** Each socket's placeholder box (its scanned band), in the input's order, then each blank's in `blanks`' order. */
  boxes: SocketBox[];
  /** Square the Top's bars, one blank body per finger group: stations of the plate, not of the
   * half's keys. The walls read them with the sockets, after them, as `boxes` lists them. Empty when the top is not
   * squared. */
  blanks: PlateSocket[];
  /** Each bar's skin and each step's as built, read whole (`barSkinReadings`), its point in the frame the plate is built
   * in (the hand's, as the bar's lines give it): the bar is told of those under the web minimum and plate:check prints
   * them all. Empty when the top is not squared. */
  skins: BarSkinReading[];
  /** The genus the finished plate must have: 0, its placeholders are plain boxes. */
  expectedGenus: number;
  /** What the plate was built with that is not as asked, one line each, for the bar: Square the Top's sections with no
   * sound place (`placeTheBars`), the plan's mends (`buildPlan`). */
  issues: string[];
  /** `issues` line for line: the keys an issue names, so the bar's line links them; empty for an issue that names none. */
  issueKeyIds: string[][];
  /** `issues` line for line: the figure an issue measures (a web short of the minimum, its thickness), so an acceptance
   * of the bar's line holds it there; null for an issue that measures none. */
  issueFigures: (CautionFigure | null)[];
  /** `issues` line for line: what fixes an issue (`LineFix`), so the bar's card carries its button; null for one with none. */
  issueFixes: (LineFix | null)[];
  log: string[];
}

/** One constructor call on a soup, with its original id and the kind source of its live triangles. A refusal names
 * the soup's edge check. */
function constructSoup(mf: ManifoldToplevel, S: Soup, what: string): { M: Manifold; id: number; source: KindSource } {
  const m = soupToMesh(S);
  let M: Manifold;
  try {
    M = solidFromArrays(mf, m);
    M.numTri();
  } catch (e) {
    const edges = checkSoupEdges(m.triVerts);
    throw new Error(`${what}: the Manifold constructor refused the mesh: ${e instanceof Error ? e.message : String(e)} (edge check ${edges.unmatchedEdges} of ${edges.totalEdges} unmatched)`, { cause: e });
  }
  const built = M.getMesh();
  const source = kindSource(m.vertProperties, m.triVerts, m.tags.map(kindOfTag));
  attachGroups(source, built);
  return { M, id: onlyRun(built.runOriginalID), source };
}

/** An original mesh's one run id (a Manifold built from a mesh reports `originalID()` -1 but
 * stamps its runs with a fresh id). */
function onlyRun(runOriginalID: Uint32Array): number {
  if (runOriginalID.length !== 1) throw new Error(`expected one run on an original mesh, found ${runOriginalID.length}`);
  return runOriginalID[0];
}

/** The join lean's pushes for each soup: the matrix's, the block's, the lone pieces' (body `k` is the `k`th lone piece). */
interface PiecePushes {
  matrix: SidePush[];
  block: SidePush[];
  web: SidePush[];
}

/** The matrix's column joins in the zipper's order: each adjacent pair of columns. Square the Top: each group's own
 * columns first (`first`), then, once each group is skinned to its bar, the rest in column order: two groups' outer
 * columns with their bars as their last stations, the group joining as one piece (`piece`); a one-key column as
 * without the bars. A group's own join starts at the bar's row, and that end is the bar's: the group's skin to its bar
 * closes it (`startOnBar`), so it is never capped. */
function matrixZips(cols: MatrixColumn[], square: SquareTop | null): { colA: number[]; colB: number[]; first: boolean; startOnBar?: boolean; piece?: number[] }[] {
  const pairs = cols.slice(1).map((_, k) => [k, k + 1] as const);
  if (!square) return pairs.map(([a, b]) => ({ colA: cols[a].sockets, colB: cols[b].sockets, first: true }));
  const g = square.colGroup;
  const pieceOf = (ci: number): number[] => (g[ci] >= 0
    ? [...square.groups[g[ci]].cols.flatMap((cj) => cols[cj].sockets), square.groups[g[ci]].barI, ...square.groups[g[ci]].bands]
    : cols[ci].sockets);
  // a band past a group's end stands in that end's chain, between the bar and the column (the skin's end runs along it)
  const endBand = (gi: number, end: 0 | 1): number[] => {
    const grp = square.groups[gi], nd = grp.rows.F[end === 0 ? 0 : grp.rows.F.length - 1];
    return 'band' in nd ? [grp.rowBands[nd.band]] : [];
  };
  return [
    ...pairs.filter(([a, b]) => g[a] >= 0 && g[a] === g[b]).map(([a, b]) => ({ colA: cols[a].sockets, colB: cols[b].sockets, first: true, startOnBar: true })),
    ...pairs.filter(([a, b]) => !(g[a] >= 0 && g[a] === g[b])).map(([a, b]) => {
      const bars = g[a] >= 0 && g[b] >= 0;
      return {
        colA: bars ? [square.groups[g[a]].barI, ...endBand(g[a], 1), ...cols[a].sockets] : cols[a].sockets,
        colB: bars ? [square.groups[g[b]].barI, ...endBand(g[b], 0), ...cols[b].sockets] : cols[b].sockets,
        first: false,
        piece: pieceOf(b),
      };
    }),
  ];
}

/** The plate's pieces placed and leaned (their own pairs, and the joins' side pushes when `joins` is given), not yet
 * lofted, as soups and as join pieces (in the plan's participant order: the lone pieces, the block, the matrix). The
 * lone pieces are the thumb rule's web keys and the "neither" sockets (a neither socket is a lone piece, like a one-key
 * column, tied in by the web hulls and the join lean at its posed place, with its own box), each its own body. */
function placePieces(
  mSockets: PlateSocket[], cols: MatrixColumn[], thumbs: PlateSocket[], thumb: ThumbPlan, neither: PlateSocket[],
  joins: PiecePushes | null, square: SquareTop | null,
): {
  S: Soup; block: { S: Soup; socks: PlateSocket[] } | null; W: Soup; web: PlateSocket[];
  pieces: JoinPiece[]; corners: Map<string, Vec3[]>; leanPairs: LeanPairRecord[]; log: string[];
} {
  const log: string[] = [];
  // the matrix (Square the Top: the bars placed with the bodies; each group's front face pushed as its pairs with its bar
  // were judged, two stitched bars paired on x)
  const S = placeBodies(mSockets);
  const barPairs = square ? barLeanPairs(square, cols, mSockets) : [];
  // a key pair a section step leans in its join is judged there, not twice
  const inJoin = new Set(barPairs.map((p) => `${p.a}|${p.b}|${p.axis}`));
  // the front face's vertices pushed as the bars' placement leaned them with their bars (`frontPushes`)
  const front = square ? frontPushes(square, mSockets) : [];
  const matrixLean = leanSockets(S, mSockets, square ? [...matrixLeanPairs(cols, mSockets).filter((p) => !inJoin.has(`${p.a}|${p.b}|${p.axis}`)), ...barPairs] : matrixLeanPairs(cols, mSockets), [...(joins?.matrix ?? []), ...front]);
  log.push(...matrixLean.log);
  if (square) {
    const barIds = new Set(square.groups.map((g) => g.bar.keyId));
    const onX = matrixLean.pairs.filter((r) => barIds.has(r.a) || barIds.has(r.b));
    log.push(`square the top: the front faces' vertices pushed by their pairs with the bars: ${front.length ? front.map((f) => `${mSockets[f.body].keyId} ${f.end! > 0 ? '+' : '-'}x ${f.head ? 'head' : 'foot'} ${f.L.toFixed(3)}`).join(', ') : 'none'}; `
      + `${onX.length} bar pairs on x${onX.length ? `: ${onX.map((r) => `${r.a}/${r.b} gap ${r.gapMm.toFixed(2)}, step ${r.stepMm.toFixed(2)}, web ${r.unleanedMm.toFixed(2)} unleaned, L ${r.leanMm.toFixed(3)}`).join('; ')}` : ''}`);
  }
  const corners = new Map(matrixLean.corners);
  const leanPairs = [...matrixLean.pairs];
  // the matrix's sides inside it: its pairs' facing sides, the sides the column joins zip, and each bar's near side, its
  // group's top sockets' far sides and every side of a band its skin takes as a row, which its skin joins
  const inner = new Set(matrixLean.paired);
  for (const g of square?.groups ?? []) {
    inner.add(`${g.barI}|1|-1`);
    for (const t of g.tops) inner.add(`${t}|1|1`);
    for (const b of g.rowBands) for (const side of ['0|1', '0|-1', '1|1', '1|-1']) inner.add(`${b}|${side}`);
  }
  for (const z of matrixZips(cols, square)) {
    const { sA, sB } = chainSides(mSockets, z.colA, z.colB, 'x');
    for (const a of z.colA) inner.add(`${a}|0|${sA}`);
    for (const b of z.colB) inner.add(`${b}|0|${sB}`);
  }
  // the thumb block from the map
  let block: { S: Soup; socks: PlateSocket[]; inner: Set<string> } | null = null;
  if (thumb.loftKeys.length) {
    const bs = placeBlockSoup(thumbs, thumb, joins?.block);
    log.push(...bs.log);
    for (const [key, c] of bs.corners) corners.set(key, c);
    leanPairs.push(...bs.leanPairs);
    block = bs;
  }
  // the lone pieces, each its own body
  const web = [...thumb.webKeys.map((i) => thumbs[i]), ...neither];
  const W = placeBodies(web);
  if (web.length) for (const [key, c] of leanSockets(W, web, [], joins?.web).corners) corners.set(key, c);
  const pieces: JoinPiece[] = [
    ...web.map((s, k) => ({ name: s.keyId, S: W, socks: web, bodies: [k], inner: new Set<string>() })),
    ...(block ? [{ name: `thumb-block-${block.socks.length}key`, S: block.S, socks: block.socks, bodies: block.socks.map((_, b) => b), inner: block.inner }] : []),
    { name: 'matrix', S, socks: mSockets, bodies: mSockets.map((_, b) => b), inner },
  ];
  return { S, block, W, web, pieces, corners, leanPairs, log };
}

/**
 * Each participant's points' outer run sides, for the plan's sliver rule (`runSliverMm`): `piece|run|axis|sign` for
 * each side of its socket's box a top corner stands on that is an outer side of a run, read in the run's frame. A
 * matrix column runs along its y (the column's frame, `inColumnFrame`), so its outer sides are its sockets' x sides; a
 * thumb row runs along the block's chain axis (the block's frame, its sockets' own), so its outer sides are its
 * sockets' sides on the other axis; a lone piece is a run of one, every side of it. A side a pair leans or a zipper
 * joins is inner (`JoinPiece.inner`) and takes no tag; a matrix body in no column (a bar, a part) takes none. Empty for
 * a point that is no box corner. The pieces are in the plan's participant order (`placePieces`): the lone pieces, the
 * block when there is one, the matrix last.
 */
function outerRunSides(pieces: JoinPiece[], parts: Participant[], cols: MatrixColumn[], thumb: ThumbPlan): string[][][] {
  const colOf = new Map(cols.flatMap((c, ci) => c.sockets.map((b) => [b, ci] as const)));
  const rowOf = new Map(thumb.chains.flatMap((ch, r) => ch.map((g) => [g, r] as const)));
  const m = pieces.length - 1, blockAt = thumb.loftKeys.length ? m - 1 : -1;
  return parts.map((p, pi) => p.where.map(({ body, local }): string[] => {
    const tpl = pieces[pi].socks[body].tpl;
    if (!near(Math.abs(local[0]), tpl.halfX) || !near(Math.abs(local[1]), tpl.halfY)) return [];
    // the run the body is in and the axes of the run's outer sides
    const ci = colOf.get(body), r = rowOf.get(thumb.loftKeys[body]);
    const [run, axes]: [string | null, (0 | 1)[]] = pi === m ? [ci === undefined ? null : `column ${ci}`, [0]]
      : pi === blockAt ? [r === undefined ? null : `row ${r}`, [thumb.chainAxis === 'x' ? 1 : 0]]
        : ['lone', [0, 1]];
    if (run === null) return [];
    return axes.flatMap((axis) => {
      const sign = Math.sign(local[axis]);
      return pieces[pi].inner.has(`${body}|${axis}|${sign}`) ? [] : [`${pi}|${run}|${axis}|${sign}`];
    });
  }));
}

/** A plan as drawn (`buildPlan`), with the participants it was drawn on, its mends' lines and its slivers' lines. */
interface DrawnPlan {
  plan: Plan;
  parts: Participant[];
  planMends: string[];
  planSlivers: string[];
}

/**
 * The placed pieces (`placePieces`) lofted and zippered; their participants, the plan, and its mends with the lofts'
 * warnings (`mends`). With `on`, the plan is `on`'s triangles on these participants (`planOnTriangles`), not drawn,
 * and the log carries `on`'s sliver lines with its own; where the participants break one of them the plan is drawn
 * once on them instead, and the log says how.
 */
function buildPieces(
  placed: ReturnType<typeof placePieces>, mSockets: PlateSocket[], cols: MatrixColumn[], thumb: ThumbPlan,
  params: SculptedPlateParams, square: SquareTop | null, on: DrawnPlan | null,
): ReturnType<typeof placePieces> & DrawnPlan & { mends: string[]; refused: string[] } {
  const { S, block, W, web } = placed;
  const log = [...placed.log];
  // the matrix: within-column lofts, column joins (an end overhanging by more than a key pitch capped, a shorter one
  // closed by the chord)
  for (const c of cols) for (let k = 0; k + 1 < c.sockets.length; k++) loftPair(S, mSockets, c.sockets[k], c.sockets[k + 1], 'y', 'fixed');
  const zipOpts = { rule: params.matrixZipper, cap: params.capEndClosure, capOverMm: COLUMN_CAP_OVERHANG_MM, capSnapMm: params.capSnapMm };
  const zips = matrixZips(cols, square);
  const warnings: string[] = [];
  const joined = (r: ReturnType<typeof joinColumns>) => { log.push(r.log); warnings.push(...r.warnings); };
  for (const z of zips.filter((z) => z.first)) joined(joinColumns(S, mSockets, z.colA, z.colB, { ...zipOpts, startUncapped: z.startOnBar }));
  // each group skinned to its bar, the bands it took in its stations; a band no group's skin takes stands under the
  // skin, its body out of the matrix (the caller unions it in) and named for the bar
  const refused: string[] = [];
  if (square) {
    const skins = square.groups.map((grp) => skinToTheBar(S, mSockets, grp, square.sgn));
    log.push(...skins.map((sk) => sk.line));
    const taken = new Set(skins.flatMap((sk) => sk.taken));
    const out = new Set(square.groups.flatMap((grp) => grp.bands).filter((b) => !taken.has(b)));
    removeTris(S, (ti) => out.has(S.triBody[ti]));
    warnings.push(...skins.flatMap((sk) => sk.refused).filter((r) => out.has(r.body)).map((r) => r.line));
    refused.push(...[...out].map((b) => mSockets[b].keyId));
  }
  for (const z of zips.filter((z) => !z.first)) joined(joinColumns(S, mSockets, z.colA, z.colB, { ...zipOpts, piece: z.piece }));
  // the thumb block lofted
  if (block) {
    const lofted = loftBlockSoup(block.S, block.socks, thumb, params);
    log.push(...lofted.log);
    warnings.push(...lofted.warnings);
  }
  // the participants and the plan
  const mp = soupParticipant(S, mSockets, 'matrix', false, params);
  const bp = block ? soupParticipant(block.S, block.socks, `thumb-block-${block.socks.length}key`, true, params) : null;
  log.push(`top outlines: matrix ${mp.loops} loops, ${mp.pinches} pinched, ${mp.part.pts2d.length} vertices${bp ? `; block ${bp.loops} loops, ${bp.pinches} pinched, ${bp.part.pts2d.length} vertices` : ''}`);
  const wp = webParticipants(W, web, params);
  const parts = [...wp, ...(bp ? [bp.part] : []), mp.part];
  const sides = outerRunSides(placed.pieces, parts, cols, thumb);
  const kept = on ? planOnTriangles(on, parts, sides, params) : null;
  if (kept && 'broken' in kept) log.push(`plan: redrawn once on the leaned corners: ${kept.broken}`);
  const { mends, slivers, ...plan } = on && kept && 'plan' in kept ? { ...kept.plan, mends: [...on.planMends, ...kept.held], slivers: [...on.planSlivers, ...kept.slivers] } : buildPlan(parts, params, sides);
  log.push(...warnings, ...slivers, ...mends);
  return { ...placed, log, parts, plan, planMends: mends, planSlivers: slivers, mends: [...warnings, ...mends], refused };
}

/**
 * The drawn plan's triangles and boundary walk on participants placed again (the join lean pushed): each plan point
 * where its participant now holds it, each triangle keeping its corners, nothing redrawn. The plan points are the
 * participants' outline points pulled `planShrinkMm` toward their participant's centre (`planPoints`). The
 * triangles hold when every participant gives the same points (body and place) and the lean turns no web or hole
 * triangle over in plan and stands no web triangle over a socket's top it was clear of (`standsOverSocket`, the rule
 * the plan keeps); else `broken` names how, and the bodies. The plan takes out each triangle (web or fill) the lean
 * thins to a sliver along one outer side of one run (`runSliverMm`, read on the moved corners; `sides` from
 * `outerRunSides`) where the boundary stays one loop without it, and walks the boundary again; `slivers` names each
 * taken out, for the log, and `held` each that stays, for the bar.
 */
function planOnTriangles(
  drawn: DrawnPlan, parts: Participant[], sides: string[][][], params: Pick<SculptedPlateParams, 'planShrinkMm'>,
): { plan: Plan; slivers: string[]; held: string[] } | { broken: string } {
  const was = drawn.parts;
  const changed = parts.filter((p, k) => !was[k] || p.keyId !== was[k].keyId || p.where.length !== was[k].where.length
    || p.where.some((w, j) => w.body !== was[k].where[j].body || !near(w.local[0], was[k].where[j].local[0]) || !near(w.local[1], was[k].where[j].local[1])));
  if (changed.length || parts.length !== was.length) return { broken: `the outline of ${changed.map((p) => p.keyId).join(', ') || 'the participants'} changed` };
  const { pts, top, bot, grip, ownerOf, bodyOf } = planPoints(parts, params.planShrinkMm);
  const sockOf: PlateSocket[] = pts.map((_, i) => parts[ownerOf[i]].bodies[bodyOf[i]]);
  const area = (P: P2[], t: CTri) => (P[t[1]][0] - P[t[0]][0]) * (P[t[2]][1] - P[t[0]][1]) - (P[t[1]][1] - P[t[0]][1]) * (P[t[2]][0] - P[t[0]][0]);
  // the triangles the lean thinned to a sliver along a run's outer side dropped first: what is gone cannot break (a
  // sliver on the drawn corners the drawn plan peeled, or holds and names)
  const sideOf = sides.flat();
  const thin = new Map(drawn.plan.webTris.flatMap((t) => {
    const w = runSliverMm(top, sideOf, t);
    return w === null || runSliverMm(drawn.plan.top, sideOf, t) !== null ? [] : [[t, w] as const];
  }));
  const dropped = dropKeepingOneLoop(pts, drawn.plan.webTris, drawn.plan.holeTris, [...thin.keys()]);
  const d: Plan = { ...drawn.plan, webTris: dropped.webTris, loop: dropped.loop ?? drawn.plan.loop, peeled: drawn.plan.peeled + thin.size - dropped.held.length };
  const named = (ts: CTri[]) => ts.map((t) => `${t.map((i) => sockOf[i].keyId).join('/')} ${thin.get(t)!.toFixed(2)} mm`).join(', ');
  const gone = [...thin.keys()].filter((t) => !dropped.held.includes(t));
  const plural = (n: number) => `${n} plan triangle${n === 1 ? '' : 's'}`;
  const slivers = gone.length ? [`plan: ${plural(gone.length)} the join lean thinned along a column's, row's or key's outer side under ${RUN_SLIVER_MM} mm wide dropped: ${named(gone)}`] : [];
  const held = dropped.held.length ? [`plan: ${plural(dropped.held.length)} the join lean thinned along a column's, row's or key's outer side under ${RUN_SLIVER_MM} mm wide kept, the outline would pinch or hole without ${dropped.held.length === 1 ? 'it' : 'them'}; the walls may fold along it: ${named(dropped.held)}`] : [];
  const flipped = [...d.webTris, ...d.holeTris].filter((t) => Math.sign(area(pts, t)) !== Math.sign(area(d.pts, t)));
  const overOf = (T: Vec3[], B: Vec3[], t: CTri) => [...new Set(t.map((i) => sockOf[i]))].some((s) => standsOverSocket([...t.map((i) => T[i]), ...t.map((i) => B[i])], s));
  const over = d.webTris.filter((t) => overOf(top, bot, t) && !overOf(d.top, d.bot, t));
  const broken = new Set([...flipped, ...over]);
  if (broken.size) {
    const bodies = [...new Set([...broken].flatMap((t) => t.map((i) => sockOf[i].keyId)))];
    return { broken: `the join lean broke ${broken.size} of its triangles (${flipped.length} turned over in plan, ${over.length} over a socket's top), on ${bodies.join(', ')}` };
  }
  let maxWebEdgeMm = 0;
  for (const t of d.webTris) for (let i = 0; i < 3; i++) maxWebEdgeMm = Math.max(maxWebEdgeMm, Math.hypot(pts[t[i]][0] - pts[t[(i + 1) % 3]][0], pts[t[i]][1] - pts[t[(i + 1) % 3]][1]));
  return { plan: { ...d, pts, top, bot, grip, maxWebEdgeMm }, slivers, held };
}

/** A side's name for the log: its socket's key and the side. */
function sideNameOf(pieces: JoinPiece[], key: string): string {
  const [pi, body, axis, sign] = key.split('|').map(Number);
  return `${pieces[pi].socks[body].keyId} side${sign > 0 ? '+' : '-'}${'xy'[axis]}`;
}

/** The socket sides a kept notch's run lies along (`joinSideKey`): each loop edge from the notch's face A to its face
 * B whose two ends stand on one side of one body, read off the plan points' places on their bodies' templates. */
function keptNotchSides(pieces: ReturnType<typeof buildPieces>, notches: Notch[]): string[] {
  const { plan, parts } = pieces;
  const places = pieces.pieces.flatMap((pc, pi) => parts[pi].where.map((w) => ({ pi, body: w.body, local: w.local, tpl: pc.socks[w.body].tpl })));
  if (places.length !== plan.pts.length) throw new Error(`plate: ${places.length} participant points for ${plan.pts.length} plan points`);
  const n = plan.loop.length;
  const at = (k: number) => places[plan.loop[((k % n) + n) % n]];
  const out = new Set<string>();
  for (const nt of notches) {
    if (nt.kind !== 'notch' || nt.verdict !== 'keep') continue;
    for (let k = nt.a; k < nt.b; k++) {
      const u = at(k), v = at(k + 1);
      if (u.pi !== v.pi || u.body !== v.body) continue;
      for (const axis of [0, 1] as const) {
        const half = axis === 0 ? u.tpl.halfX : u.tpl.halfY;
        for (const sign of [-1, 1]) if (near(u.local[axis], sign * half) && near(v.local[axis], sign * half)) out.add(joinSideKey(u.pi, { body: u.body, axis, sign }));
      }
    }
  }
  return [...out];
}

/**
 * Builds the plate. Throws when a stage cannot close its mesh (the reference's failures). A tented half
 * (`sculptedPlate.tent.ts`) is built in the hand's frame, its sockets with the tent taken out, and the finished plate is
 * turned back by the same turn; a half with no tent is built as given.
 */
export function buildSculptedPlate(input: SculptedPlateInput): SculptedPlateResult {
  const tent = handTentOf(input.sockets);
  if (!tent) return buildPlateAsGiven(input);
  const turns = tentTurns(tent);
  const built = buildPlateAsGiven({ ...input, sockets: input.sockets.map((s) => turnSocket(s, turns.into)) });
  const back = plateTurn(turns.back);
  const [px, py, pz] = tent.pivot;
  return {
    ...built,
    mesh: back.mesh(built.mesh),
    perimeter: built.perimeter.map((p) => ({ ...p, top: back.point(p.top), bot: back.point(p.bot) })),
    plan: back.plan(built.plan),
    blanks: built.blanks.map((b) => ({ ...turnSocket(b, turns.back), tpl: b.tpl })),
    log: [
      `tent: built in the hand's frame, turned back ${((Math.abs(tent.aboutYRad) * 180) / Math.PI).toFixed(1)} deg about board Y and ${((tent.aboutXRad * 180) / Math.PI).toFixed(1)} deg about board X through (${px.toFixed(1)}, ${py.toFixed(1)}, ${pz.toFixed(1)})`,
      ...built.log,
    ],
  };
}

/** The plate on the sockets as given (in the hand's frame for a tented half). */
function buildPlateAsGiven(input: SculptedPlateInput): SculptedPlateResult {
  const { mf } = input;
  const params: SculptedPlateParams = DEFAULT_SCULPTED_PLATE_PARAMS;
  const log: string[] = [];
  const handles: Array<Manifold | null> = [];
  try {
    // ---- every socket with its own box, then the map: the matrix from the assignment, the "neither" sockets
    const own = plateSockets(input.sockets, input.board);
    const sockets = own.socks.map(inColumnFrame);
    log.push(...own.log);
    const nonThumb = sockets.filter((s) => !s.isThumb);
    const thumbs = sockets.filter((s) => s.isThumb);
    const map = matrixColumns(nonThumb);
    const neither = map.neither.map((i) => nonThumb[i]);
    const realM = nonThumb.filter((s) => s.matrixCell);
    // the columns index the matrix sockets
    const mIndex = new Map(realM.map((s, i) => [s.keyId, i]));
    for (const c of map.matrix) c.sockets = c.sockets.map((i) => mIndex.get(nonThumb[i].keyId)!);
    // Square the Top: the bars, bodies of the matrix after its sockets, placed on the matrix AS
    // BUILT: the matrix pairs lean first, on the matrix alone, and the bars read those leaned corners, so the
    // skin they predict is the skin the build lays; the plate's lean (`buildPieces`) then pairs the bars for their own lean.
    // The "neither" sockets (the faceplate parts and the keys in no column and no thumb row) above the keys are taken in
    // as the keys are.
    const placed = input.squareTop ? placeTheBars(realM, map.matrix, input.squareTop, {
      boxes: new Map(realM.map((s) => [s.keyId, s.tpl])),
      corners: leanSockets(placeBodies(realM), realM, matrixLeanPairs(map.matrix, realM)).corners,
    }, neither) : null;
    const square = placed?.square ?? null;
    // a "neither" socket the bars took in is a body of the matrix after the bars, in the bars' order, its band a station
    // of their skin; no lone piece the web ties in; every other "neither" socket is a lone piece
    const takenIn = new Set(square?.parts ?? []);
    const partSocks = (square?.parts ?? []).map((id) => neither.find((s) => s.keyId === id)!);
    const lone = neither.filter((s) => !takenIn.has(s.keyId));
    const cols = map.matrix;
    const blanks = square ? square.groups.map((grp) => grp.bar) : [];
    const mSockets = square ? [...realM, ...blanks, ...partSocks] : realM;
    if (placed) log.push(...placed.log);    // every box the plate is built of: the sockets, then the bars
    const plateSocks = blanks.length ? [...sockets, ...blanks] : sockets;
    const columnOf = new Map(cols.flatMap((c, ci) => c.sockets.map((i) => [mSockets[i].keyId, ci] as const)));
    const boxName = (s: PlateSocket) => `${(2 * s.tpl.halfX).toFixed(2)} x ${(2 * s.tpl.halfY).toFixed(2)} x ${s.tpl.depth.toFixed(2)}`;
    log.push(`map: ${mSockets.length} matrix keys in ${cols.length} columns from the assignment: ${cols.map((c) => `${c.hand} ${c.column} = [${c.sockets.map((i) => `${mSockets[i].keyId}(r${mSockets[i].matrixCell!.rowFromHome})`).join(' ')}]`).join('; ')}; `
      + `${thumbs.length} thumbs ${thumbs.map((s) => s.keyId).join(', ')}; ${neither.length} neither ${neither.length ? neither.map((s) => `${s.keyId} (${takenIn.has(s.keyId) ? 'taken in by the bars, a body of the matrix' : 'a lone piece woven in'}, its box ${boxName(s)})`).join(', ') : 'none'}`);
    const thumb = thumbRule(thumbs, params);
    log.push(...thumb.log);

    // ---- the pieces (the matrix, the thumb block, the lone pieces) placed and leaned by their own pairs, lofted, and
    //      the plan drawn on them once, and its notch walk; the joins judged on that plan's web (`judgeJoins`), a kept
    //      notch's faces standing as posed; the pieces placed with the join lean and lofted again, the plan kept on the
    //      same triangles (drawn once more only where the lean breaks one, `planOnTriangles`), and no second lean
    const first = placePieces(mSockets, cols, thumbs, thumb, lone, null, square);
    const drawn = buildPieces(first, mSockets, cols, thumb, params, square, null);
    const boxes = new Map(plateSocks.map((s) => [s.keyId, s.tpl]));
    const drawnWalk = perimeterNotches(drawn.plan, plateSocks, params, input.notchMap, columnOf);
    const posed = new Set(keptNotchSides(drawn, drawnWalk.notches));
    const joins = judgeJoins(drawn.pieces, drawn.plan, drawn.parts, drawn.corners, posed);
    const nWeb = thumb.webKeys.length + lone.length;
    // ---- a notch the walk keeps only on the leaned plate: its side faces stand as posed too, the pieces placed and
    //      lofted again without their push, on the same triangles, until no kept notch's face is pushed; the join's
    //      other sides keep their push
    const unleaned = new Set<string>();
    const pushedSides = new Set(joins.pushes.flatMap((ps, pi) => ps.map((p) => joinSideKey(pi, p))));
    let pieces: ReturnType<typeof buildPieces>, lean: PlateLean, walk: NotchWalk;
    for (;;) {
      if (!joins.leaned) {
        pieces = drawn;
        lean = { boxes, corners: drawn.corners };
        walk = drawnWalk;
        break;
      }
      const pushes = joins.pushes.map((ps, pi) => ps.filter((p) => !unleaned.has(joinSideKey(pi, p))));
      const leaned = placePieces(mSockets, cols, thumbs, thumb, lone, {
        web: pushes.slice(0, nWeb).flat(),
        block: first.block ? pushes[nWeb] : [],
        matrix: pushes[pushes.length - 1],
      }, square);
      pieces = buildPieces(leaned, mSockets, cols, thumb, params, square, drawn);
      lean = { boxes, corners: pieces.corners };
      walk = perimeterNotches(pieces.plan, plateSocks, params, input.notchMap, columnOf);
      const more = keptNotchSides(pieces, walk.notches).filter((k) => pushedSides.has(k) && !unleaned.has(k));
      if (!more.length) break;
      for (const k of more) unleaned.add(k);
    }
    log.push(...pieces.log, ...joinLeanLog(joins));
    // the bars were judged on the matrix as its pairs alone lean it; the joins have since moved corners they stand on,
    // so each bar is read again where it stands, on the lean as built
    const barsAgain = square && input.squareTop ? placeTheBars(realM, map.matrix, input.squareTop, lean, neither, square).issues : [];
    log.push(...barsAgain.map((issue) => issue.message));
    const asPosed = [...joins.asPosed, ...unleaned];
    if (asPosed.length) log.push(`join lean: a kept notch's faces left as posed: ${asPosed.map((k) => sideNameOf(pieces.pieces, k)).join(', ')}${unleaned.size ? ` (${[...unleaned].map((k) => sideNameOf(pieces.pieces, k)).join(', ')} kept only on the leaned plate, its pieces lofted again)` : ''}`);
    const { S, plan, parts, web } = pieces;
    // each bar's skin and each step's as built, read whole: the bar's one word on the skin, and plate:check's
    const skins = square ? barSkinReadings(S, square.groups) : [];
    // each plan point's socket and its place in it, in the plan's order (the participants', which are the pieces')
    const homes = pieces.pieces.flatMap((pc, pi) => parts[pi].where.map((w) => ({ sock: pc.socks[w.body], local: w.local })));
    const matrix = constructSoup(mf, S, 'matrix');
    handles.push(matrix.M);

    // ---- the thumb block from the map
    let block: { M: Manifold; id: number; source: KindSource } | null = null;
    if (pieces.block) {
      const bc = constructSoup(mf, pieces.block.S, 'thumb block');
      handles.push(bc.M);
      block = bc;
    }

    // ---- plan-and-lift and the one union
    const webHulls = buildWebHulls(mf, plan, { homes, gripMm: params.webGripMm });
    const hulls = webHulls.hulls;
    handles.push(...hulls);
    log.push(...webHulls.log);
    // the lone pieces' bodies built as the matrix is (the template placed in float64, one constructor
    // call on the float32 soup), so a hull corner and the body vertex it stands on are the same bits
    // and the union meets a face it shares with a body as one face, not two a hair apart
    const webBodies = web.length ? constructSoup(mf, pieces.W, 'lone pieces') : null;
    if (webBodies) handles.push(webBodies.M);
    // a "neither" socket no skin takes as a station stands under the skin: its body unioned in, the skin under it cut away
    const under = partSocks.filter((s) => pieces.refused.includes(s.keyId));
    const underBodies = under.length ? constructSoup(mf, placeBodies(under), 'bands under the bars') : null;
    if (underBodies) handles.push(underBodies.M);
    const unioned = unionPlate(mf, [matrix.M, ...(block ? [block.M] : []), ...(webBodies ? [webBodies.M] : []), ...(underBodies ? [underBodies.M] : []), ...hulls]);
    handles.push(unioned);
    const plateM = cutUnderBands(mf, unioned, under, handles);
    plateM.numTri();
    log.push(`plan ${plan.pts.length} points (${parts.map((p) => `${p.keyId} ${p.pts2d.length}`).join(' + ')}), ${plan.webTris.length} web triangles kept, ${plan.notchFills} participant-only step fills entered, ${plan.holeTris.length} hole triangles, ${plan.peeled} peeled, max web edge ${plan.maxWebEdgeMm.toFixed(1)} mm; union of ${1 + (block ? 1 : 0) + web.length + under.length} bodies and ${hulls.length} hulls`);

    // kinds through the union: each run's original id names its input (a hull's names none: web)
    const sources = new Map<number, KindSource>([[matrix.id, matrix.source]]);
    if (block) sources.set(block.id, block.source);
    if (webBodies) sources.set(webBodies.id, webBodies.source);
    if (underBodies) sources.set(underBodies.id, underBodies.source);
    const um = plateM.getMesh();
    const unionKinds = kindsFromRuns(um, sources, 'web');
    if (um.numProp !== 3) throw new Error(`union mesh has ${um.numProp} properties per vertex, expected 3`);

    // ---- the notch walk (on the plan, above) and the fill on the joined plate
    log.push(...walk.log);
    const fr = fillNotches(um.vertProperties, um.triVerts, unionKinds, plan, walk.notches, plateSocks, params.capSnapMm, lean);
    log.push(...fr.log);
    let F: Manifold;
    try {
      F = solidFromArrays(mf, fr);
      F.numTri();
    } catch (e) {
      throw new Error(`notch fill: the Manifold constructor refused the filled plate: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
    }
    handles.push(F);
    const filled = F.getMesh();
    const fillSource = kindSource(fr.vertProperties, fr.triVerts, fr.kinds);
    attachGroups(fillSource, filled);
    const kinds = kindsFromRuns(filled, new Map([[onlyRun(filled.runOriginalID), fillSource]]), null);

    // ---- the perimeter: the plan's walk with the fills' cut points on it, each filled run collapsed
    //      to its wall
    const after = planAfterFill(plan, walk.notches, fr.fills);
    const notches: NotchWalk = { ...walk, notches: after.notches };
    const n = after.plan.loop.length;
    const drop = new Set<number>();
    for (const nt of after.notches) if (fr.fills.some((f) => f.name === nt.name)) for (let k = nt.first; k <= nt.last; k++) drop.add(((k % n) + n) % n);
    // each point named by the socket it stands on: the nearest body of the piece that owns it
    const ownerAt = (pi: number): string => {
      const [x, y, z] = after.plan.top[pi];
      let best = parts[after.plan.ownerOf[pi]].bodies[0];
      let bestD = Infinity;
      for (const b of parts[after.plan.ownerOf[pi]].bodies) {
        const p = b.worldPosition;
        const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
        if (d < bestD) { bestD = d; best = b; }
      }
      return best.keyId;
    };
    const perimeter: PerimeterPoint[] = [];
    after.plan.loop.forEach((pi, k) => {
      if (drop.has(k)) return;
      perimeter.push({ top: after.plan.top[pi], bot: after.plan.bot[pi], owner: ownerAt(pi) });
    });
    log.push(`notch fill: ${fr.fills.length} of ${walk.notches.length} notches filled; perimeter ${plan.loop.length} vertices before, ${perimeter.length} after`);
    // the bar's lines for a web the build leaves under the minimum: a join's (the hulls between pieces) and a pair's (the
    // matrix's and the thumb block's own facing sides, whose lean stopped short) and a Square the Top skin's as built; a
    // bar is named among them by its key id, its name, so the card names it (it is no body the viewport selects or lights)
    const noFix = <T extends object>(line: T): T & { fix: LineFix | null } => ({ ...line, fix: null });
    const short = [...joinShortLines(joins).map(noFix), ...leanShortLines(pieces.leanPairs).map(noFix), ...barSkinShortLines(skins)];
    const barIssues = [...(placed?.issues ?? []), ...barsAgain];

    return {
      mesh: copyArrays(filled),
      kinds,
      perimeter,
      thumb,
      notches,
      plan: after.plan,
      boxes: [...own.socks, ...blanks].map(({ tpl }) => ({ halfX: tpl.halfX, halfY: tpl.halfY, depth: tpl.depth })),
      blanks,
      skins,
      expectedGenus: 0,
      issues: [...barIssues.map((issue) => issue.message), ...pieces.mends, ...short.map((line) => line.message), ...fr.warnings],
      issueKeyIds: [...barIssues.map((issue) => issue.keyIds), ...pieces.mends.map(() => []), ...short.map((line) => line.keyIds), ...fr.warnings.map(() => [])],
      issueFigures: [...barIssues.map(() => null), ...pieces.mends.map(() => null), ...short.map((line) => line.figure), ...fr.warnings.map(() => null)],
      issueFixes: [...barIssues.map((issue): LineFix | null => (issue.bar ? { kind: 'ease_bar', bar: issue.bar } : null)), ...pieces.mends.map(() => null), ...short.map((line) => line.fix), ...fr.warnings.map(() => null)],
      log,
    };
  } finally {
    disposeAll(...handles);
  }
}
