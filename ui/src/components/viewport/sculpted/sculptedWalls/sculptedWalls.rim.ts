/**
 * sculptedWalls.rim.ts -- each station's frame at the plate's edge: the direction the wall leaves by, the edge it
 * leaves from, and the edge's extension across a jog. Nothing moves an edge afterwards.
 *
 * The edge is the plate's own: the station's top, the plate edge vertex itself. There is no rim: the wall leaves
 * the plate where the plate ends. Where a face leans out the plumb rule has already pushed the station's top out over
 * its bottom (`sculptedWalls.plumbTops.ts`), so the end face the wall leaves from is the plate's, plumb or as plumb as
 * the departure disparity makes it.
 *
 * The leave: along the plate top, the direction square to the station's up with the station's plan heading kept, so
 * the wall's curve leaves tangent to the surface it comes from; a leave off the desk's horizontal, up or down, is drawn
 * toward it by the departure disparity (`departed`). The up is the perimeter's own surface there (`sculptedWalls.rimStations.ts`),
 * whatever the edge comes from; the heading is the station's, a unit plan vector at every station, never the
 * surface's. The direction is read as the surface's tilt in the station's vertical plane (`plateDirection`), an angle,
 * so a surface standing vertical leaves plumb and nothing divides by the up's vertical part; past vertical (a top
 * facing down) it leaves plumb too.
 *
 * A reflex corner's stations (a fan, or the one station of a swallowed corner) share the vertex as their edge. The
 * jogs: `jogFrames`, below, the one place an edge is extended past its top.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { RimJog, RimStations } from './sculptedWalls.rimStations';
import { add } from './sculptedWalls.geom';

/** The frame at one station: the station's up `n`, its outward direction in plan `o` (unit, z 0), its top (the plate
 * edge's point), the edge the wall leaves from (the top, or across a jog the top extended), how far the edge runs out
 * from the top (`ext`, along `dTop`; 0 everywhere but a jog's recessed station, whose edge is also moved along the run
 * when the jog leans, `jogFrames`), the direction the wall's curve leaves by, and its part in a jog (`jog`: the
 * recessed side, whose edge is extended, or the protruding side; `null` off a jog). */
export interface RimFrame { n: Vec3; dTop: Vec3; o: Vec3; top: Vec3; edge: Vec3; ext: number; leave: Vec3; jog: 'recessed' | 'protruding' | null }

/** The frame at every station (see the header), the jogs extended; then each station's leave drawn toward the desk's
 * horizontal by the departure disparity (`departed`). */
export function rimFrames(st: RimStations, departureDisparity: number): RimFrame[] {
  const frames = st.top.map((top, j): RimFrame => {
    const n = st.up[j], o = st.out[j];
    const dTop = plateDirection(o, n);
    return { n, o, dTop, top, edge: top, ext: 0, leave: dTop, jog: null };
  });
  return jogFrames(frames, st.jogs).map((f) => ({ ...f, leave: departed(f.leave, f.o, departureDisparity) }));
}

/** THE DEPARTURE DISPARITY: a leave `v` that departs off the desk's horizontal (the case's frame, the walls' own), up or
 * down, by some angle leaves at that angle times (1 - `disparity` / 100), its plan heading kept (`o`, the station's,
 * where the leave stands plumb); a level leave is never touched. Up and down alike, so a notch whose leaves swing from
 * one side of level to the other (a thumb block beside a column) swings by that share less. Only the round's departure
 * moves: the edge is the plate's. */
function departed(v: Vec3, o: Vec3, disparity: number): Vec3 {
  const plan = Math.hypot(v[0], v[1]);
  const angle = Math.atan2(v[2], plan);
  if (angle === 0) return v;
  const h: Vec3 = plan > 0 ? [v[0] / plan, v[1] / plan, 0] : o;
  const a = angle * (1 - disparity / 100);
  return [h[0] * Math.cos(a), h[1] * Math.cos(a), Math.sin(a)];
}

/** The direction in the plate at a station with up `n` along the plan direction `o`: square to the up with the plan
 * heading kept, the surface's tilt in the vertical plane of `o`, from -90 to 90 degrees. */
function plateDirection(o: Vec3, n: Vec3): Vec3 {
  const rise = -(o[0] * n[0] + o[1] * n[1]);
  const tilt = Math.atan2(n[2] < 0 ? -rise : rise, Math.abs(n[2]));
  return [o[0] * Math.cos(tilt), o[1] * Math.cos(tilt), Math.sin(tilt)];
}

/**
 * The edge spans a jog by extension: the recessed station's edge is pushed out in
 * its own plate plane, along its own direction (the runs', `plateEdgeStations`), to the protruding station's edge line
 * (the line through that edge along the runs, in plan), so its extension there is the jog's offset and the two edges
 * stand on one plumb line, whichever side is higher. The step face is under the
 * extended edge; the top rows between the two columns are one facet from the one side's top to the other's. A jog
 * whose step LEANS BACK along the run (the second edge round the loop behind the first along the
 * runs' way) also moves the recessed edge along the run, rising as the run does, to the
 * protruding edge's plan point, so the step piece has no plan length. Both columns then leave their edges along their
 * own plate tops by the same rule as every column. Returns new frames.
 */
function jogFrames(frames: RimFrame[], jogs: RimJog[]): RimFrame[] {
  const out = frames.slice();
  for (const { recessed, protruding, first, runRise } of jogs) {
    const f = frames[recessed], p = frames[protruding];
    // The plan distance from the recessed top out to the protruding edge's line, over the plate direction's plan run.
    const reach = (p.edge[0] - f.top[0]) * f.o[0] + (p.edge[1] - f.top[1]) * f.o[1];
    const plan = f.dTop[0] * f.o[0] + f.dTop[1] * f.o[1];
    const ext = plan > 1e-9 ? Math.max(0, reach) / plan : f.ext;
    let edge = add(f.top, f.dTop, ext);
    // The runs' way round the loop (counter-clockwise: the outward side is its right), and the step's lean along it.
    const t: Vec3 = [-f.o[1], f.o[0], 0];
    const along = (p.edge[0] - edge[0]) * t[0] + (p.edge[1] - edge[1]) * t[1];
    if ((first === recessed ? along : -along) < 0) edge = add(edge, [t[0], t[1], runRise], along);
    out[recessed] = { ...f, ext, edge, jog: 'recessed' };
    out[protruding] = { ...p, jog: 'protruding' };
  }
  return out;
}
