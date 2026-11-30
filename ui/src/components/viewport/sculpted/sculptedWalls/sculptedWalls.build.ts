/**
 * sculptedWalls.build.ts -- the wall pipeline: the plate in, the shell out. The walls read no part: the parts on
 * them are seated and checked after this stage, on the walls it hands on (`sculptedShell.build.ts`).
 *
 * The perimeter band removed and the opening walked (`sculptedWalls.stitch.ts`); the floor plane; then the skin chain,
 * one rule per stage:
 *   1. the stations: one at every plate edge vertex and nowhere else, a fan at a convex vertex (by the reach) and at a
 *      reflex one (by the footer's smoothing radius), one station with the runs' direction at each end of a jog, one on
 *      the bisector at a slight turn or along a run; each with the perimeter's own surface for its up, from sockets,
 *      plate or parts alike (`sculptedWalls.rimStations.ts`); over a face that leans out the stations' top pushed out
 *      along the plate top toward the face's own bottom by the departure disparity's share, capped, the plate itself
 *      untouched (the plumb rule, `sculptedWalls.plumbTops.ts`);
 *   2. the frame at each station: the edge the wall leaves from is the station's top, the plate's own edge, the wall
 *      leaving along the plate top, a leave off the desk's horizontal, up or down, drawn toward it by the departure disparity; a jog's
 *      recessed edge extended to the protruding edge's line (`sculptedWalls.rim.ts`);
 *   3. the reach: past the edge, a round of one radius R then a glide at G to the floor (`sculptedWalls.skins.ts`
 *      `stationReach`);
 *   4. the footer line, built last: the plate edge pushed out by each station's reach, then out by the smoothing radius
 *      and back in, one smooth line; each reflex corner judged on it by its own two faces (`reflexCorners`):
 *      a corner the line swallows is rebuilt as one station on the bisector and stages 1 to 4 run again; then each
 *      plate edge segment whose stretch of the line bows from a floor chord by more than the facet rule (`facetSagMm`)
 *      split into more even pieces, and each whose top edge rises more than the dot spacing a piece split by its rise
 *      (the rise rule), a station at each new vertex, and stages 1 to 4 run again until no run
 *      asks for more, the split put in the soup and the line built a last time from the final stations; every floor
 *      end ON the line in station order, an open corner's fan between its faces' places, a run's stations along it by
 *      arc length between the run's two ends; the inner line the line pulled in by the thickness, each inner end the
 *      inner line's point its outer end's place carries to, in order, the end the inner skin is drawn to and ends on;
 *      a line with a neck under twice the thickness refused there (`sculptedWalls.footer.ts`);
 *   5. the outer skin's profile: each column a round and a glide in its own plane, on its line
 *      (`sculptedWalls.skins.ts` `sampleSkin`, `sculptedWalls.profile.ts`);
 *   6. the relax: the outer skin's interior samples relaxed toward one surface between its pinned foot row and floor
 *      row, ramped at the foot only (`sculptedWalls.relax.ts`);
 *   7. the miter: the outer skin's rows cut, in plan only, where its ribbons still run back or cross
 *      (`sculptedWalls.miter.ts`); then the inner skin, built from the finished outer surface: drawn in each outer
 *      column's plane on its own line (the plate's underside, the end face plumb, the offset round and glide, no column
 *      behind its foot), every sample held at least the thickness under the outer surface along its normal (a jog's
 *      columns read on their runs' side), each column ended on its inner end from where it comes down to its floor, a
 *      convex fan's rows within one thickness of its foot (and any
 *      still turning back) made the inner corner line, and any run of a row stepping back against the row as drawn
 *      made one point (`sculptedWalls.skins.ts` `holdUnderOuter`, `innerCornerLines`);
 *   8. the stitch (`stitchSkin`), the floor annulus (`stitchFloor`), the flange (`sculptedWalls.flange.ts`) or the lip
 *      and ridge on the two skins' ends (`sculptedWalls.ridge.ts`), then one Manifold constructor call on the plate
 *      remainder plus the wall. No union, no hull.
 *
 * Never throws to the shell: a defect the walls are built with is named on the
 * result (`issues`: a perimeter edge the band found no face on, a flange screw hole not cut) and the mesh is what it
 * is; a wall that cannot be built at all (the opening pinches or does not close, the soup's edges do not pair, the
 * constructor refuses it, the flange and the lip both on, a baseplate column that would stand through the ridge,
 * `sculptedWalls.ridge.ts`) throws here with the place and the number, and the shell's
 * walls stage turns that into the half's not-built issue (`sculptedShell.build.ts`: the plate alone on screen).
 * Pure: no store, no React, no viewport; every Manifold handle made here is disposed here (`shell/outline2d`
 * `disposeAll`), and the result is plain data. With `LYKILL_LINES` set the build prints one `WALL_RIBBONS <json>` line,
 * per station its plate edge vertex, its socket's key, whether it stands along a run, top, direction, up, edge, rim width, part in a jog
 * and floor ends (`ribbonsDump`), and one `WALL_LOOP <json>` line, the footer line's points `[x, y]`.
 *
 * The perimeter. The walls read the plan's boundary walk as the plate returns it (`perimeter`): the socket bodies' own
 * vertices, where the web hulls are seated. Those points only place the band's quads, which carry
 * a 0.15 mm tolerance; the edge the columns stand on is the opening's own boundary, vertices of the plate mesh. The edge
 * kinds need the plan's owners and the filled notches' edges, which the perimeter does not carry, so they are read from
 * `plan` and `notches`, and the result is checked point for point against `perimeter`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel, Vec2, Vec3 } from 'manifold-3d';
import { disposeAll } from '../../shell/outline2d';
import { solidFromArrays } from '../../manifold';
import { checkSoupEdges } from '../../shell/shellChecks';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import type { SculptedPlateResult } from '../sculptedPlate';
import type { ColumnParams } from './sculptedWalls.columnParams';
import { bottomFeet, rimOwners, topFeet, type Feet } from './sculptedWalls.feet';
import { buildFlange, flangeRowZ, type FlangeBuild } from './sculptedWalls.flange';
import { BOX_ASK_MM, socketFrames, type SocketFrames } from './sculptedWalls.geom';
import { miterSkin, ribbonDirections, type MiterReport } from './sculptedWalls.miter';
import { buildRidge, refuseColumnsThroughRidge, ridgeHeights, ridgeRings } from './sculptedWalls.ridge';
import { rimFrames, type RimFrame } from './sculptedWalls.rim';
import { bottomShift, plateEdgeOf, plateEdgeStations, plateEdgeWithRuns, splitPlateRuns, type RimStations } from './sculptedWalls.rimStations';
import { PLUMB_CAP_THICKNESSES, plumbPushes, plumbStations, pushesOn } from './sculptedWalls.plumbTops';
import { relaxSkin } from './sculptedWalls.relax';
import { holdUnderOuter, innerCornerLines, innerFolds, sampleSkin, stationReach, type InnerFold } from './sculptedWalls.skins';
import { chordBows, footerEnds, footerInnerLine, footerLoop, reflexCorners, runPieces, type ReflexCorner } from './sculptedWalls.footer';
import { indexBoundary, plateEdgeSet, pv, removeBand, stitchFloor, stitchSkin } from './sculptedWalls.stitch';
import {
  PERIMETER_EDGE_KINDS,
  type CTri,
  type PerimeterEdgeKind,
  type SculptedLipResult,
  type SculptedWallsParams,
  type SculptedWallsResult,
  type WallPerimeter,
  type WallSkinReport,
  type WallSoup,
  type PlateEdge,
} from './sculptedWalls.types';
import { JOG_SPAN_MM } from '../sculptedPlate/sculptedPlate.jog';

interface SculptedWallsInput {
  mf: ManifoldToplevel;
  /** The finished plate (`buildSculptedPlate`). Not modified. */
  plate: SculptedPlateResult;
  /** The same sockets the plate was built from, in the same order. */
  sockets: SocketCriticalPoints3D[];
  params: SculptedWallsParams;
}

/** The plan's boundary walk after the notch fill, which is what the walls read of the plan: the walk's places left
 * (`pos`), each one's top and bottom point and its owner, and each fill's one edge (`a>b`, places of the walk). */
export function perimeterAfterFill(plate: SculptedPlateResult): { pos: number[]; top: Vec3[]; bot: Vec3[]; owner: number[]; fillEdge: Set<string> } {
  const { plan } = plate;
  const n = plan.loop.length;
  const w = (k: number): number => ((k % n) + n) % n;
  const keep = Array.from({ length: n }, () => true);
  const fillEdge = new Set<string>();
  for (const nt of plate.notches.notches) {
    if (nt.verdict === 'keep') continue;
    for (let k = nt.first; k <= nt.last; k++) keep[w(k)] = false;
    fillEdge.add(`${w(nt.a)}>${w(nt.b)}`);
  }
  const pos = Array.from({ length: n }, (_, k) => k).filter((k) => keep[k]);
  return {
    pos,
    top: pos.map((k) => plan.top[plan.loop[k]]),
    bot: pos.map((k) => plan.bot[plan.loop[k]]),
    owner: pos.map((k) => plan.ownerOf[plan.loop[k]]),
    fillEdge,
  };
}

/** The perimeter the band is measured against, with each edge's kind. */
function wallPerimeter(plate: SculptedPlateResult, F: SocketFrames): WallPerimeter {
  const { pos, top, bot, owner, fillEdge } = perimeterAfterFill(plate);
  const m = pos.length;
  if (m !== plate.perimeter.length) throw new Error(`the plan's walk leaves ${m} perimeter vertices, the plate returned ${plate.perimeter.length}`);
  top.forEach((p, i) => {
    const q = plate.perimeter[i].top;
    if (p[0] !== q[0] || p[1] !== q[1] || p[2] !== q[2]) throw new Error(`perimeter vertex ${i} at (${p.map((x) => x.toFixed(2)).join(', ')}) differs from the plate's`);
  });
  const sock = top.map((p) => F.socketOfPt(p, BOX_ASK_MM));
  const kinds: PerimeterEdgeKind[] = Array.from({ length: m }, (_, i) => {
    const j = (i + 1) % m;
    if (fillEdge.has(`${pos[i]}>${pos[j]}`)) return 'fill';
    if (owner[i] !== owner[j]) return 'thumb web side';
    if (sock[i] >= 0 && sock[i] === sock[j]) return 'socket side';
    return 'loft side';
  });
  return { top, bot, kinds };
}

function skinReport(feet: Feet, st: ReturnType<typeof stitchSkin>, drop: [number, number]): WallSkinReport {
  return { columns: feet.footIdx.length, snapped: feet.snapped, inserted: feet.inserted, cells: st.cells, quads: st.quads, clusterTris: st.clusterTris, tris: st.tris.length, dropMm: drop };
}

/** The ribbons dump (`LYKILL_LINES`): per station its plate edge vertex, its socket's key, whether it stands along a run, its top, outward direction, up, rim width, edge,
 * its part in a jog (`recessed`, `protruding` or null), and the outer and inner floor ends as built (after the miter),
 * rounded to a micron. */
function ribbonsDump(st: RimStations, frames: RimFrame[], outerEnds: Vec3[], innerEnds: Vec3[], F: SocketFrames): string {
  const r = (v: Vec3): number[] => v.map((x) => Math.round(x * 1000) / 1000);
  return JSON.stringify(frames.map((f, j) => ({
    vertex: st.vertex[j], key: F.sockets[st.owner[j]].keyId, along: st.along[j], top: r(f.top), out: r(f.o), up: r(f.n), widthMm: Math.round(f.ext * 1000) / 1000, edge: r(f.edge), jog: f.jog,
    outerEnd: r(outerEnds[j]), innerEnd: r(innerEnds[j]),
  })));
}

/** Builds the walls on the plate (see the header): the defects named on `issues`; throws, with the place and the number,
 * when the walls cannot be built at all. */
export function buildSculptedWalls(input: SculptedWallsInput): SculptedWallsResult {
  const { mf, plate, params } = input;
  if (params.flange.enabled && params.lip.enabled) throw new Error('the flange and the baseplate lip are two mounting modes; turn one off');
  if (params.lip.enabled) refuseColumnsThroughRidge(params.lip);
  const handles: Array<Manifold | null> = [];
  try {
    const F = socketFrames(input.sockets, plate.boxes);
    const per = wallPerimeter(plate, F);
    const log: string[] = [];
    const counts = PERIMETER_EDGE_KINDS.map((k) => `${k} ${per.kinds.filter((x) => x === k).length}`);
    log.push(`perimeter: ${per.top.length} vertices and edges after the notch fill; edges by kind: ${counts.join(', ')}`);
    // ---- the plate as a soup
    const src = plate.mesh;
    const nv = src.vertProperties.length / 3;
    const V: number[] = [];
    for (let i = 0; i < nv; i++) V.push(src.vertProperties[i * 3], src.vertProperties[i * 3 + 1], src.vertProperties[i * 3 + 2]);
    const T: CTri[] = [];
    for (let t = 0; t < src.triVerts.length / 3; t++) T.push([src.triVerts[3 * t], src.triVerts[3 * t + 1], src.triVerts[3 * t + 2]]);
    const W: WallSoup = { V, T, live: T.map(() => true), kind: [...plate.kinds], bd: new Set(), bdTriOf: new Map() };

    // ---- the band and the opening, the floor
    const band = removeBand(W, per, F, params.bandTolMm, params.bandUpDeg, params.clusterMm, log);
    const floorZ = floorZOf(W, params.floorZ, params.floorRaiseMm);
    // The baseplate mode: both skins end on the plinth's top, the inner one on the lip ring.
    const lipZ = params.lip.enabled ? ridgeHeights(floorZ, params.lip) : null;
    const flangeOn = params.flange.enabled;
    const outerEndZ = flangeOn ? flangeRowZ(floorZ, params.flange).zTop : lipZ ? lipZ.baseTopZ : floorZ;
    const innerEndZ = lipZ ? lipZ.baseTopZ : floorZ;
    indexBoundary(W);
    const owners = rimOwners(W, F);
    // The socket zone is the deepest placeholder's depth (each socket's scanned band).
    const zoneMm = Math.max(...plate.boxes.map((b) => b.depth));
    const cp: ColumnParams = {
      zoneMm,
      thicknessMm: params.thicknessMm,
      shoulderRadiusMm: params.shoulderRadiusMm,
      curveRows: params.curveRows,
    };

    // ---- 1 to 4. the stations, the frame at each, the reach and the footer line; each reflex corner judged on the line
    // by its two faces, apart by more than the dot spacing; a swallowed one rebuilt as one station and the
    // four stages run again; then the runs: each whose stretch of the line bows from a floor chord by more
    // than the facet rule, or whose top edge rises more than the rise rule allows a piece (`riseStepMm`), split
    // into more even pieces and the four stages run again, until no run asks for more; the
    // split put in the soup and the four stages run a last time: the line is built last, from the final stations
    const edge0 = plateEdgeOf(W, band.topRim);
    // The plumb rule: the stations' top over a face that leans out pushed out along the plate top toward the face's own
    // bottom, by the departure disparity's share (`sculptedWalls.plumbTops.ts`); the plate is not touched.
    const plumb = plumbPushes(edge0, per, params.departureDisparity, params.thicknessMm, params.dotSpacingMm);
    const pr = plumb.report;
    log.push(`plumb: the departure disparity ${params.departureDisparity}, ${pr.pushed} of ${pr.corners} perimeter corners (${pr.vertices} plate edge vertices) pushed out over a face that leans out, ${pr.capped} held at the cap of ${PLUMB_CAP_THICKNESSES} times the thickness${pr.at ? `; the farthest ${pr.planMm.toFixed(2)} mm out in plan and ${pr.riseMm.toFixed(2)} mm up at (${pr.at.map((v) => v.toFixed(1)).join(', ')}), ${F.sockets[F.nearestSocket(pr.at)].keyId}` : ''}`);
    const spacing = {
      fanStepRad: params.dotSpacingMm / Math.max(params.dotSpacingMm, 2 * params.shoulderRadiusMm),
      reflexStepRad: params.dotSpacingMm / Math.max(params.dotSpacingMm, params.footerSmoothingMm),
      blendSpacingMm: params.dotSpacingMm,
    };
    // The rise rule: a run whose top edge climbs gets a station for every this much of its rise, the dot
    // spacing again, so a step that runs down the plate's up (a stagger's side) is no one sliver row from its high end
    // to its low one; heights only, the stations on the plate edge, their ends spread on the line as along any run.
    const riseStepMm = params.dotSpacingMm;
    const chain = (onEdge: PlateEdge, swallowedIds: ReadonlySet<number>, along: ReadonlySet<number>) => {
      const st = plumbStations(plateEdgeStations(onEdge, owners, spacing, swallowedIds, along), pushesOn(onEdge, plumb.at));
      const fr = rimFrames(st, params.departureDisparity);
      const re = stationReach(fr, params.shoulderRadiusMm, params.glideDeg, outerEndZ);
      const lp = footerLoop(mf, st.top, st.out, re.fromTopMm, params.footerSmoothingMm, params.roundSegments);
      const corners = reflexCorners(lp, st.top, st.out, re.fromTopMm, st.reflex, st.along, params.dotSpacingMm);
      const jogStation = st.top.map(() => false);
      for (const { recessed, protruding } of st.jogs) { jogStation[recessed] = true; jogStation[protruding] = true; }
      // The floor's very edge holds the full thickness across the glide: the inward offset is the thickness over the
      // glide's cosine, so the edge measured square to the glided face is the thickness itself.
      const innerLine = footerInnerLine(mf, lp, params.thicknessMm / Math.cos((params.glideDeg * Math.PI) / 180), params.roundSegments);
      const ends = footerEnds(lp, st.top, st.out, re.fromTopMm, corners, jogStation, st.along, innerLine, outerEndZ, innerEndZ);
      return { stations: st, frames: fr, reach: re, loop: lp, corners, ends };
    };
    const judged = chain(edge0, new Set(), new Set());
    const swallowed = judged.corners.filter((c) => !c.open);
    const swallowedIds = new Set(swallowed.map((c) => edge0.ids[judged.stations.vertex[c.first]]));
    const cornered = swallowed.length ? chain(edge0, swallowedIds, new Set()) : judged;
    const bowsBefore = chordBows(cornered.loop, cornered.ends.at);
    // The runs, judged on each line built: per plate edge segment `k` (vertex `k` to `k + 1` of the plate edge as the
    // band leaves it) its count of pieces; a jog's step is no run (no ribbon there).
    const pieces = new Map<number, number>();
    let built = cornered, index = edge0.ids.map((_, k) => k), passes = 0;
    for (;;) {
      const st = built.stations, at = built.ends.at, bows = chordBows(built.loop, at);
      const steps = new Set(st.jogs.map((g) => g.first));
      const own = st.top.map((_, j) => j).filter((j) => !st.along[j]);
      const segOf = new Map(index.map((v, k) => [v, k]));
      let grew = false;
      own.forEach((j, i) => {
        const jn = own[(i + 1) % own.length];
        if (st.vertex[jn] === st.vertex[j] || steps.has(j)) return;
        // The run's chords: from its first end through its stations along to its last.
        let worst = 0;
        for (let x = j; x !== jn; x = (x + 1) % st.top.length) worst = Math.max(worst, bows[x]);
        const k = segOf.get(st.vertex[j])!, m = pieces.get(k) ?? 1;
        const bowed = worst > params.facetSagMm;
        const byRise = Math.ceil(Math.abs(st.top[jn][2] - st.top[j][2]) / riseStepMm);
        if (!bowed && !(m < byRise)) return;
        pieces.set(k, Math.max(byRise, bowed ? Math.max(m + 1, runPieces(built.loop, at[j], at[jn], params.facetSagMm)) : m));
        grew = true;
      });
      if (!grew) break;
      const split = plateEdgeWithRuns(edge0, pieces, owners);
      index = split.index;
      built = chain(split.edge, swallowedIds, split.along);
      passes++;
    }
    let edge = edge0;
    let edgeB = plateEdgeOf(W, band.botRim);
    let along = new Set<number>();
    if (pieces.size) {
      // The bottom's segments split at the same places, vertex for vertex under the top's (`bottomFeet`).
      const shift = bottomShift(edge0, edgeB);
      const top = splitPlateRuns(W, band.topRim, edge0, pieces, owners);
      if (shift !== null) {
        const R = edge0.ids.length;
        const bottom = splitPlateRuns(W, band.botRim, edgeB, new Map([...pieces].map(([k, m]) => [(k + shift) % R, m])), owners);
        edgeB = plateEdgeOf(W, bottom.rim);
      }
      edge = plateEdgeOf(W, top.rim);
      along = new Set(top.added);
    }
    const { stations, frames, reach, loop, ends } = pieces.size ? chain(edge, swallowedIds, along) : cornered;
    const plateEdges = plateEdgeSet(W);

    // ---- 5 to 7. the outer skin's columns, relaxed and mitered, and stitched; then the inner skin under it
    const feetO = topFeet(edge, stations.vertex);
    const colO = sampleSkin(W, feetO, frames, ends.outer, cp, F, null);
    relaxSkin(W, colO.S, params.relaxPasses, params.relaxLambda, params.relaxRampRows);
    // A jog's step piece takes the runs' direction in the miter, never the step's.
    const steps = new Set(stations.jogs.map((g) => g.first));
    const miterO = miterSkin(W, colO.S, ribbonDirections(frames.map((f) => f.top), frames.map((f) => f.o), colO.heads, steps));
    const stO = stitchSkin(W, colO.S, feetO.footIdx, feetO.newRim, plateEdges, params.clusterMm);
    // The inner skin: drawn against each outer column as built, then held the thickness under the finished outer skin
    // and ended on its floor, its convex fans' turns made corner lines. It is neither relaxed nor mitered on its own:
    // it follows the outer skin, which was.
    const feetI = bottomFeet(W, edge, edgeB, stations.vertex, owners, per);
    const colI = sampleSkin(W, feetI, frames, ends.inner, cp, F, colO.columns);
    const heldI = holdUnderOuter(W, colI.S, colI.rimRows, colO, params.thicknessMm, steps);
    innerCornerLines(W, colI.S, heldI.drawn, feetI.footIdx, stations.reflex, params.thicknessMm);
    const folds = innerFolds(W, colI.S, heldI.facing);
    const stI = stitchSkin(W, colI.S, feetI.footIdx, feetI.newRim, plateEdges, params.clusterMm);
    // A column the miter cut at the floor ends at the point the miter moved it to; an inner column ends where it came
    // down to its floor.
    const last = (S: number[][]): number[] => S.map((c) => c[c.length - 1]);
    const endO = last(colO.S).map((v) => pv(W, v)), endI = last(colI.S).map((v) => pv(W, v));
    if ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.LYKILL_LINES) {
      console.log(`WALL_RIBBONS ${ribbonsDump(stations, frames, endO, endI, F)}`);
      console.log(`WALL_LOOP ${JSON.stringify(loop.map((q) => q.map((x) => Math.round(x * 1000) / 1000)))}`);    }

    // ---- the log: the stations and the edge, the miter, the skins, the profile
    const D = frames.length;
    const widths = frames.map((f) => f.ext);
    const wMin = Math.min(...widths), wMax = Math.max(...widths);
    const past = reach.pastEdgeMm, from = reach.fromTopMm;
    const onLine = ends.outer.map((e, j) => Math.hypot(e[0] - frames[j].top[0], e[1] - frames[j].top[1]));
    const R = params.shoulderRadiusMm;
    const shortOf = reach.fittedMm.filter((r) => r < R - 1e-9).length;
    const jogs = stations.jogs.map(({ recessed, protruding, offsetMm }) => {
      const fr = frames[recessed], fp = frames[protruding];
      return `${F.sockets[stations.owner[recessed]].keyId} to ${F.sockets[stations.owner[protruding]].keyId} ${offsetMm.toFixed(2)} mm (the recessed edge extended ${fr.ext.toFixed(2)} mm, ${(fr.edge[2] - fp.edge[2]).toFixed(2)} mm over the protruding one)`;
    });
    const cornerNote = (c: ReflexCorner): string => `${F.sockets[F.nearestSocket(judged.stations.top[c.first])].keyId} (vertex ${judged.stations.vertex[c.first]}, ${c.gapMm.toFixed(2)} mm)`;
    const opened = judged.corners.filter((c) => c.open);
    const cornersNote = `reflex corners judged by their faces' places on the line, apart over ${params.dotSpacingMm} mm: open ${opened.length}${opened.length ? ` (${opened.map(cornerNote).join(', ')})` : ''}, swallowed ${swallowed.length}, one station each${swallowed.length ? ` (${swallowed.map(cornerNote).join(', ')})` : ''}`;
    // The stations along the runs and the line's largest bow from a floor chord before them and after.
    const bowNote = (bows: number[], st: RimStations): string => {
      const j = bows.reduce((b, x, i) => (x > bows[b] ? i : b), 0);
      return `${bows[j].toFixed(2)} mm (station ${j}, ${F.sockets[F.nearestSocket(st.top[j])].keyId})`;
    };
    const runKeys = [...pieces].sort((a, b) => a[0] - b[0]).map(([k, m]) => `${F.sockets[F.nearestSocket(edge0.points[k])].keyId} ${m - 1}`);
    const alongNote = `stations along the runs where the line bows over ${params.facetSagMm} mm or the top rises over ${riseStepMm} mm a piece: ${along.size} on ${pieces.size} runs${pieces.size ? ` (${runKeys.join(', ')})` : ''}, judged over ${passes} pass${passes === 1 ? '' : 'es'}; the line's largest bow from a floor chord ${bowNote(bowsBefore, cornered.stations)} before them, ${bowNote(chordBows(loop, ends.at), stations)} after`;
    log.push(`edge: the plate's own, ${zoneMm.toFixed(2)} mm deep (the socket zone), ${D} stations on ${edge.points.length} plate edge vertices; extended across jogs ${wMin.toFixed(2)} to ${wMax.toFixed(2)} mm, ${widths.filter((w) => !(w > 0)).length} stations at the top itself; the shoulder R ${R} mm and the glide ${params.glideDeg} degrees reaching ${Math.min(...past).toFixed(2)} to ${Math.max(...past).toFixed(2)} mm past the edges (${shortOf} with a smaller round fitted to their drop), ${Math.min(...from).toFixed(2)} to ${Math.max(...from).toFixed(2)} mm from the tops; the footer line ${loop.length} points, smoothing D ${params.footerSmoothingMm} mm, the ends on it ${Math.min(...onLine).toFixed(2)} to ${Math.max(...onLine).toFixed(2)} mm from their tops; spans ${jogs.length} jog${jogs.length === 1 ? '' : 's'} under ${JOG_SPAN_MM} mm${jogs.length ? `: ${jogs.join(', ')}` : ''}; ${cornersNote}; ${alongNote}`);
    const miterNote = (m: MiterReport): string => `${m.moved} samples moved, the most ${m.maxMoveMm.toFixed(2)} mm${m.maxAt ? ` at (${m.maxAt.map((v) => v.toFixed(1)).join(', ')}), ${F.sockets[F.nearestSocket(m.maxAt)].keyId}` : ''}`;
    log.push(`miter: outer skin ${miterNote(miterO)}`);
    const outerR = skinReport(feetO, stO, colO.drop);
    const innerR = skinReport(feetI, stI, colI.drop);
    const skinNote = (s: WallSkinReport, name: string): string => `${name} skin: ${s.columns} columns (${s.snapped} feet on rim vertices, ${s.inserted} rim vertices inserted), drop ${s.dropMm[0].toFixed(1)} to ${s.dropMm[1].toFixed(1)} mm, ${s.cells} first-row cells (${s.clusterTris} hairline cluster triangles), ${s.quads} quads, ${s.tris} triangles`;
    log.push(`columns: ${skinNote(outerR, 'outer')}; ${skinNote(innerR, 'inner')}${feetI.matched ? '' : ` (the inner feet by nearest point: the plate edge's top and bottom differ in count; ${feetI.paired} over their perimeter corner's own bottom${feetI.reordered ? `; ${feetI.reordered} put back in the top's order` : ''})`}`);
    const r = colO.profile, ri = colI.profile;
    log.push(`profile: the round R ${R} mm (fitted ${r.roundMm[0].toFixed(2)} to ${r.roundMm[1].toFixed(2)}), the glide ${params.glideDeg} degrees, the surface relaxed ${params.relaxPasses} passes by ${params.relaxLambda} over a ramp of ${params.relaxRampRows} rows, ${params.curveRows} samples per column; end face bottoms ${ri.faceBottomMm[0].toFixed(2)} to ${ri.faceBottomMm[1].toFixed(2)} mm out (least at ${ri.faceBottomLeast ? `${ri.faceBottomLeast.keyId} (${ri.faceBottomLeast.at.map((v) => v.toFixed(1)).join(', ')})` : '-'}), ${ri.pulledBack.length} at or behind the socket's edge, ${ri.behindFoot.length} behind the foot on their line (the profile from the foot${ri.behindFoot.length ? `: ${[...new Set(ri.behindFoot.map((b) => b.keyId))].join(', ')}` : ''})`);

    // ---- 8. the floor (or the flange and the floor, or the lip)
    const wallTris: CTri[] = [...stO.tris, ...stI.tris];
    let flange: FlangeBuild | null = null;
    let lip: SculptedLipResult | null = null;
    let ridgeFoldedAt: Vec2 | null = null;
    if (lipZ) {
      // The plinth's rings are the columns' ends, index for index.
      const plan = (q: Vec3): Vec2 => [q[0], q[1]];
      const rings = ridgeRings(endO.map(plan), endI.map(plan));
      ridgeFoldedAt = rings.foldedAt;
      const built = buildRidge(W, rings, last(colO.S), last(colI.S), lipZ);
      wallTris.push(...built.tris);
      lip = { baseplateTopZ: lipZ.baseplateTopZ, ridgeRing: rings.ridgeRing, innerRing: rings.innerRing };
      log.push(`lip: the wall vertical from z ${lipZ.wallBottomZ.toFixed(2)} (floor ${floorZ.toFixed(2)}) to z ${lipZ.baseTopZ.toFixed(2)}, the ridge from the baseplate's top ${lipZ.baseplateTopZ.toFixed(2)} to ${lipZ.ridgeTopZ.toFixed(2)} and its chamfer to ${lipZ.baseTopZ.toFixed(2)}; both skins end on it; ${endI.length} inner column ends, ridge ring ${rings.ridgeRing.length}, outer ${rings.outerRing.length}; ${built.tris.length} triangles (floor ${built.floorTris})`);
    } else if (!flangeOn) {
      const f = stitchFloor(W, last(colI.S), last(colO.S), new Set([...stO.lastRowEdges, ...stI.lastRowEdges]));
      wallTris.push(...f.tris);
      log.push(`floor: annulus zipper ${colI.S.length} inner against ${colO.S.length} outer ends, ${f.tris.length} triangles, longest cross edge ${f.maxCrossMm.toFixed(2)} mm (thickness ${params.thicknessMm})`);
    } else {
      flange = buildFlange(mf, W, last(colO.S), last(colI.S), floorZ, params.flange, params.roundSegments, params.dotSpacingMm);
      log.push(...flange.log);
      wallTris.push(...flange.tris);
      if (flange.floorRing) {
        const f = stitchFloor(W, last(colI.S), flange.floorRing, new Set([...stI.lastRowEdges, ...flange.floorRingEdges]));
        wallTris.push(...f.tris);
      }
    }

    // ---- the defects the walls are built with, named
    const issues: string[] = [];
    const issueKeyIds: string[][] = [];
    const empty = band.emptyEdges;
    if (empty.length) {
      const at = empty.map((e) => `${e} (${F.sockets[F.nearestSocket(per.top[e])].keyId}, ${per.kinds[e]})`);
      issues.push(`the band found no face on ${empty.length} of ${per.top.length} perimeter edges: ${at.join(', ')}`);
      issueKeyIds.push([...new Set(empty.map((e) => F.sockets[F.nearestSocket(per.top[e])].keyId))]);
    }
    // An end face whose bottom lies behind its foot on the footer line: the inner profile is drawn from the foot instead.
    // That is the walls' own rule at work, not a defect, so it is said in the log and is no issue.
    if (ri.behindFoot.length) {
      const keys = [...new Set(ri.behindFoot.map((b) => b.keyId))];
      log.push(`the end face is behind its foot on the footer line at ${ri.behindFoot.length} station${ri.behindFoot.length === 1 ? '' : 's'} (${keys.join(', ')}): the inner profile is drawn from the foot there`);
    }
    // A footer station left at the place of the station before it, or behind it, on the line after the spreading.
    if (ends.unordered.length) {
      const keys = [...new Set(ends.unordered.map((j) => F.sockets[F.nearestSocket(stations.top[j])].keyId))];
      issues.push(`the footer line holds ${ends.unordered.length} station${ends.unordered.length === 1 ? '' : 's'} out of order (${keys.join(', ')}): each stands at the place of the station before it or behind it`);
      issueKeyIds.push(keys);
    }
    // A bay narrower than its walls' reach: the walls in it are drawn to the floor across its mouth. It is named by its
    // two sides' keys, the near side's without the far side's, so no key is named twice; a bay whose near side holds
    // no other key lies in one key's walls and is named by that key alone.
    for (const bay of ends.bays) {
      const keyOf = (j: number): string => F.sockets[stations.owner[j]].keyId;
      const farKey = keyOf(bay.far);
      const nearKeys = [...new Set(bay.side.map(keyOf))].filter((k) => k !== farKey);
      const where = nearKeys.length ? `between ${nearKeys.join(', ')} and ${farKey}` : `at ${farKey}`;
      issues.push(`the walls in the bay ${where} cannot reach the floor in the bay: the bay is narrower than the walls' reach (${bay.acrossMm.toFixed(1)} mm across where they reach ${bay.reachMm.toFixed(1)} mm); they are drawn to the floor across its mouth`);
      issueKeyIds.push([...new Set([...bay.stations, bay.far].map(keyOf))]);
    }
    if (ridgeFoldedAt) {
      issues.push(`the ridge at the wall's foot folds back on itself at (${ridgeFoldedAt[0].toFixed(1)}, ${ridgeFoldedAt[1].toFixed(1)}): the wall is doubled there and can read thin`);
      issueKeyIds.push([]);
    }
    if (flange && flange.skippedHoles) {
      issues.push(`the flange cut ${flange.holes} of ${flange.holes + flange.skippedHoles} screw holes: ${flange.skippedHoles} with no place passing the ${params.flange.holeMarginMm} mm margin`);
      issueKeyIds.push([]);
    }
    // The inner skin through the outer: a foot (the plate's bottom edge) outside the outer skin, its depth read to 0.1 mm,
    // or a cell turned against it (`innerFolds`). A READING FOR THE BUILD LOG ONLY, never a line in the bar: a single
    // turned cell reads on walls that are sound solids (a thumb corner's), so neither reading names a broken wall.
    // No issue is an error (`errorAt` stays empty) until a reading is proved to be one.
    const errorAt = new Set<number>();
    const footDepth = heldI.footDepthMm.map((d) => Math.round(d * 10) / 10);
    const feetOut = footDepth.map((d, j) => (d < 0 ? j : -1)).filter((j) => j >= 0);
    for (const run of stationRuns([...feetOut, ...folds.flatMap((f) => [f.j, (f.j + 1) % D])], D)) {
      const inRun = new Set(run);
      const cells = folds.filter((f) => inRun.has(f.j));
      const feet = feetOut.filter((j) => inRun.has(j));
      const keys = [...new Set(run.map((j) => F.sockets[stations.owner[j]].keyId))];
      const span = keys.length > 1 ? `from ${keys[0]} to ${keys[keys.length - 1]}` : `at ${keys[0]}`;
      const deepest = feet.reduce((w, j) => (footDepth[j] < footDepth[w] ? j : w), feet[0] ?? -1);
      const worst = cells.reduce((w: InnerFold | null, c) => (!w || c.cos < w.cos ? c : w), null);
      const at = (q: Vec3): string => `(${q.map((v) => v.toFixed(1)).join(', ')})`;
      const what = [
        ...(feet.length ? [`its foot on the plate's bottom edge stands up to ${(-footDepth[deepest]).toFixed(1)} mm outside the outer skin at ${feet.length} station${feet.length === 1 ? '' : 's'}, the most at ${at(pv(W, colI.S[deepest][0]))}`] : []),
        ...(worst ? [`${cells.length} of its cells turn back against the outer skin, the most at ${at(worst.at)}`] : []),
      ];
      log.push(`inner skin against the outer skin ${span} (stations ${run[0]} to ${run[run.length - 1]}): ${what.join('; ')}`);
    }

    // ---- the shell: the plate remainder plus the wall, one constructor call
    const tv: number[] = [];
    for (let t = 0; t < W.T.length; t++) if (W.live[t]) tv.push(...W.T[t]);
    const plateLive = tv.length / 3;
    for (const t of wallTris) tv.push(...t);
    const triVerts = Uint32Array.from(tv);
    const edges = checkSoupEdges(triVerts);
    log.push(`shell soup: ${W.V.length / 3} vertices, ${tv.length / 3} triangles (plate remainder ${plateLive}, wall ${wallTris.length}), ${edges.totalEdges} edges, ${edges.unmatchedEdges} not shared exactly once each way`);
    if (edges.unmatchedEdges) throw new Error(`the shell soup has ${edges.unmatchedEdges} of ${edges.totalEdges} edges not shared exactly once each way`);
    const soupVerts = Float32Array.from(W.V);
    let M: Manifold;
    try {
      M = solidFromArrays(mf, { vertProperties: soupVerts, triVerts });
      handles.push(M);
      M.numTri();
    } catch (e) {
      throw new Error(`the Manifold constructor refused the shell (${tv.length / 3} triangles): ${e instanceof Error ? e.message : String(e)}`, { cause: e });
    }
    // Checks the property count before the copy-out, so it stays out of `arraysOfSolid`.
    const out = M.getMesh();
    if (out.numProp !== 3) throw new Error(`the shell mesh has ${out.numProp} properties per vertex, expected 3`);
    return {
      mesh: { vertProperties: Float32Array.from(out.vertProperties), triVerts: Uint32Array.from(out.triVerts) },
      ownMesh: ownTrianglesOf(W, wallTris),
      floorZ,
      outline: flange ? flange.outerRing : endO.map((q): Vec2 => [q[0], q[1]]),
      expectedGenus: plate.expectedGenus + (flange ? flange.holes : 0),
      lip,
      skins: { outer: colO.S.map((c) => c.map((v) => pv(W, v))), inner: colI.S.map((c) => c.map((v) => pv(W, v))) },
      issues,
      issueKeyIds,
      issueErrors: issues.map((_, i) => errorAt.has(i)),
      log,
    };
  } finally {
    disposeAll(...handles);
  }
}

/** Stations grouped by stretch of wall, round the loop of `D`: a station within two of the last one's is in its
 * stretch. Each stretch's stations, every one from its first to its last, in order round the loop. */
function stationRuns(at: number[], D: number): number[][] {
  if (!at.length) return [];
  const cols = [...new Set(at)].sort((a, b) => a - b);
  // Start after the widest gap round the loop, so no stretch is cut where the loop closes.
  let start = 0, gap = -1;
  cols.forEach((j, i) => {
    const g = (j - cols[(i - 1 + cols.length) % cols.length] + D) % D || D;
    if (g > gap) { gap = g; start = i; }
  });
  const runs: number[][] = [];
  for (let i = 0; i < cols.length; i++) {
    const j = cols[(start + i) % cols.length];
    const last = runs[runs.length - 1];
    if (last && (j - last[last.length - 1] + D) % D <= 2) last.push(j); else runs.push([j]);
  }
  return runs.map((run) => {
    const stations: number[] = [];
    for (let j = run[0]; ; j = (j + 1) % D) { stations.push(j); if (j === run[run.length - 1]) break; }
    return stations;
  });
}

/** The wall's triangles as a mesh of their own: the soup's vertices they use, in the order they first use them. */
function ownTrianglesOf(W: WallSoup, tris: CTri[]): SculptedWallsResult['ownMesh'] {
  const at = new Map<number, number>();
  const verts: number[] = [];
  const triVerts = new Uint32Array(tris.length * 3);
  tris.forEach((tri, t) => tri.forEach((v, c) => {
    let i = at.get(v);
    if (i === undefined) { i = at.size; at.set(v, i); verts.push(W.V[3 * v], W.V[3 * v + 1], W.V[3 * v + 2]); }
    triVerts[3 * t + c] = i;
  }));
  return { vertProperties: Float32Array.from(verts), triVerts };
}

/** The floor plane: the caller's z, or the plate's lowest vertex minus the raise. */
function floorZOf(W: WallSoup, floorZ: number | null, floorRaiseMm: number): number {
  if (floorZ !== null) return floorZ;
  let low = Infinity;
  for (let i = 2; i < W.V.length; i += 3) if (W.V[i] < low) low = W.V[i];
  return low - floorRaiseMm;
}
