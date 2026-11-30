/**
 * mountToWall.cutter.ts -- THE CUTTER A PCB PART CARRIES: one code for every port of a part rigid on a PCB's top face
 * (`mountToWall.pcbCut.ts`: a PCB board's MCU's USB-C, a connector's: `MountOpening`, from the part's
 * `dimensions.json`). A part on a wall carries its openings in its own model and is set in whole, the wall cut for its
 * band (`mountToWall.setIn.ts`); no cutter runs for it.
 *
 * A cutter is ONE PROFILE A CONNECTION TYPE (`PortProfile`: a rectangle with its own corner radius, or a round), the
 * plug's housing's size, one shape the whole way through (no step: a stepped hole leaves a frame of wall too thin to
 * print on its side). The hole as cut is the shape offset by the profile's clearance, so its corner is the radius plus
 * the clearance. The profile's corner is the part's one declaration of its cut's rounding: the wall mount's sleeve bore
 * (`mountToWall.sleeve.ts`, from the same profiles) and a measured mouth's run (`mountToWall.box.ts`, from the
 * folder's `portFacts.cornerMm`) take their corners from the folder the same way, in the section built here
 * (`roundedRectOf`). It is placed on the connector's FACE, square to the face's axis, its width along the face's width
 * axis, and runs from `holeStartBehindFaceMm` behind the face (a declared number, so nothing between the face and the
 * hole's start is left outside it, and no sliver can stand there at any wall angle) out along the axis THROUGH ALL:
 * lengthened past the case's box by `CUTTER_PAST_CASE_MM`, it cuts every case body it passes (a wall, the faceplate,
 * both at a corner) and nothing of the other half. Nothing of it is measured from the wall.
 *
 * THE SLIVER RULE: a hole never leaves a sliver. For each case body the cutter cuts (the walls; on a flat case the
 * faceplate over its underside), every face of that body beside one of the hole's four sides (the face's width either
 * way, its height either way), looking away from the hole and standing within the thin-wall floor the checks assert
 * (`SLIVER_FLOOR_MM`) of that side over the hole's span and the cutter's run, bounds a sliver: the profile grows on that
 * side alone until it runs past the farthest of those faces by the floor, so the opening runs out through it (a notch
 * into the plate's underside, a wall's end at a corner). The faces are read from the bodies as the cutter is posed, the
 * same meshes it is read against; the faces it passes through (square to its axis) bound no sliver. The other sides
 * keep the declared profile, one shape the whole way through. The line names each side's faces and what was swallowed.
 *
 * FAIL LOUDLY: a cutter that passes through the baseplate (below the floor datum, inside the case's outline, where the
 * walls are not), as posed or as grown to swallow a sliver (a sliver to the baseplate is never swallowed), or that
 * meets no case body (the walls, and on a flat case the faceplate over the walls' outline from its underside up), is
 * not cut; the report's `misfit` names it in the collisions bar.
 *
 * WHERE: a part rigid on a PCB's top face (`mountToWall.pcbCut.ts`, which cuts the walls and the faceplate by the same
 * rule, the faceplate read alone).
 *
 * Each cutter is built in the part's frame and posed into the build frame (the caller subtracts it there). Pure: no
 * store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { CrossSection, Manifold, ManifoldToplevel, Mat4, Vec2 } from 'manifold-3d';
import { disposeAll, signedArea, toPolygons } from '../shell/outline2d';
import { DEFAULT_LINE_WIDTH_MM } from '../shell/shellChecks';
import type { MountOpening, PortProfile } from './mountToWall.types';

/** A cutter runs this far past the case's box along its axis, mm: past every body of the half (the faceplate on the
 * walls of a flat case among them). */
const CUTTER_PAST_CASE_MM = 10.0;
/** A cutter meets a body when it takes more than this of it, mm3. */
const MEETS_MIN_MM3 = 0.001;
const ROUND_SEGMENTS = 16;
const CIRCLE_SEGMENTS = 64;
/** The thin-wall floor the checks assert, mm (two lines, as the pocket's swap reads it): case between a hole's side
 * and a face beyond it thinner than this is a sliver the hole swallows, and a grown side runs this far past the face. */
const SLIVER_FLOOR_MM = 2 * DEFAULT_LINE_WIDTH_MM;
/** A face whose unit normal's z in the build frame is at least this is named a top, at most its negative an underside. */
const LEVEL_FACE_MIN_COS = 0.7;

/** The case a cutter is read against: the floor datum (the baseplate's top) and, on a flat case, the faceplate's
 * underside (the plate a body of its own over the walls), both z in the build frame. No floor datum: the body read is
 * the faceplate alone (a PCB part's cut in it), which has no baseplate under it; the walls' read refuses that. */
export interface CutterCase {
  datumZ?: number;
  ceilingZ?: number;
}

/** What a part's cutters did on one half. */
interface CutterResult {
  /** The cutters as one solid in the build frame, the caller's to subtract and delete; `null` with none cut. */
  cutter: Manifold | null;
  /** One line per cutter cut. */
  lines: string[];
  /** The bar's line for a cutter not cut (it meets no case body, or passes through the baseplate, or cannot be built);
   * `null` with none. */
  misfit: string | null;
}

/** A rounded rectangle `widthMm` by `heightMm` about its centre, its four corners arcs of radius `cornerMm` (0: a
 * square one): the one rounded section every cut of a part is made of. Its handles go on `keep`. */
export function roundedRectOf(mf: ManifoldToplevel, widthMm: number, heightMm: number, cornerMm: number, keep: <T extends { delete(): void }>(x: T) => T): CrossSection {
  const coreWidth = widthMm - 2 * cornerMm;
  const coreHeight = heightMm - 2 * cornerMm;
  // A corner of half the width or the height leaves a core with no extent (a circle, a stadium): a square of no size is
  // empty, so the hull of the two end discs is the section.
  if (cornerMm > 0 && Math.min(coreWidth, coreHeight) <= 0) {
    const disc = keep(mf.CrossSection.circle(cornerMm, CIRCLE_SEGMENTS));
    const end = (sign: number): CrossSection => keep(disc.translate([sign * Math.max(0, coreWidth) / 2, sign * Math.max(0, coreHeight) / 2]));
    return keep(mf.CrossSection.hull([end(1), end(-1)]));
  }
  const core = keep(mf.CrossSection.square([coreWidth, coreHeight], true));
  return cornerMm > 0 ? keep(core.offset(cornerMm, 'Round', 2, ROUND_SEGMENTS)) : core;
}

/** A profile's section as cut, about its centre: its shape offset by its clearance. */
function sectionOf(mf: ManifoldToplevel, p: PortProfile, keep: <T extends { delete(): void }>(x: T) => T): CrossSection {
  if (p.shape === 'round') return keep(mf.CrossSection.circle(p.sizeMm[0] / 2 + p.clearanceMm, CIRCLE_SEGMENTS));
  const c = p.clearanceMm;
  return roundedRectOf(mf, p.sizeMm[0] + 2 * c, p.sizeMm[1] + 2 * c, p.cornerMm + c, keep);
}

/** A profile as the log names it: the shape, and the hole as cut. */
function profileText(p: PortProfile): string {
  const c = p.clearanceMm;
  if (p.shape === 'round') return `${p.sizeMm[0].toFixed(2)} mm round plus ${c.toFixed(2)} a side: the hole ${(p.sizeMm[0] + 2 * c).toFixed(2)} mm round`;
  return `${p.sizeMm[0].toFixed(2)} x ${p.sizeMm[1].toFixed(2)} r ${p.cornerMm.toFixed(2)} plus ${c.toFixed(2)} a side: the hole ${(p.sizeMm[0] + 2 * c).toFixed(2)} x ${(p.sizeMm[1] + 2 * c).toFixed(2)} r ${(p.cornerMm + c).toFixed(2)}`;
}

/** The face's own frame in the part's frame: the width axis, the height axis, the axis out of the face, the face's
 * centre at the origin. A proper rotation. */
function faceFrameOf(o: MountOpening): THREE.Matrix4 {
  const a = new THREE.Vector3(...o.axis).normalize();
  const u = new THREE.Vector3(...o.widthAxis).normalize();
  const v = new THREE.Vector3().crossVectors(a, u);
  return new THREE.Matrix4().makeBasis(u, v, a).setPosition(...o.faceCentreMm);
}

/** The case's bodies a cut is read against, in the build frame: the walls' box, the baseplate's room (below the floor
 * datum inside the walls' outline, less the walls; none with no floor datum) and, on a flat case, the faceplate's
 * (over its underside inside that outline). Its solids go on `keep`. */
function caseBodiesOf(mf: ManifoldToplevel, walls: Manifold, at: CutterCase, keep: <T extends { delete(): void }>(x: T) => T) {
  const box = walls.boundingBox();
  const tall = box.max[2] - box.min[2] + 2 * CUTTER_PAST_CASE_MM;
  const outline = keep(walls.project());
  const filled = keep(new mf.CrossSection(toPolygons(outline).filter((poly) => signedArea(poly) > 0), 'Positive'));
  const slab = keep(filled.extrude(tall));
  const baseplate = at.datumZ === undefined ? null : keep(keep(slab.translate([0, 0, at.datumZ - tall])).subtract(walls));
  const plate = at.ceilingZ === undefined ? null : keep(slab.translate([0, 0, at.ceilingZ]));
  return { box, baseplate, plate };
}

/** The volume of `a` inside `b`, mm3. */
function overlapMm3(a: Manifold, b: Manifold): number {
  const both = a.intersect(b);
  try {
    return both.getProperties().volume;
  } finally {
    both.delete();
  }
}

/** A mesh's vertex positions, three floats a vertex, from manifold's interleaved properties. */
function positionsOf(m: { vertProperties: Float32Array; numProp: number }): Float32Array {
  const out = new Float32Array((m.vertProperties.length / m.numProp) * 3);
  for (let i = 0, j = 0; i < m.vertProperties.length; i += m.numProp, j += 3) {
    out[j] = m.vertProperties[i]; out[j + 1] = m.vertProperties[i + 1]; out[j + 2] = m.vertProperties[i + 2];
  }
  return out;
}

/** A side of a hole in the face's frame: the axis (0 the face's width, 1 its height) and the way out from the hole. */
interface HoleSide { name: string; axis: 0 | 1; sign: 1 | -1 }
const SIDES: readonly HoleSide[] = [
  { name: 'width +', axis: 0, sign: 1 }, { name: 'width -', axis: 0, sign: -1 },
  { name: 'height +', axis: 1, sign: 1 }, { name: 'height -', axis: 1, sign: -1 },
];

/** A case body as the sliver rule reads it: its owner's name for the line ("the walls'"), its vertices (build frame)
 * and its triangles. */
interface BodyFaces { name: string; verts: Float32Array; tris: Uint32Array }

const bodyFacesOf = (name: string, body: Manifold): BodyFaces => {
  const m = body.getMesh();
  return { name, verts: positionsOf(m), tris: Uint32Array.from(m.triVerts) };
};

/** What the sliver rule read on one side of a hole: the faces it passes through there, the faces beside the hole that
 * bound a sliver (their bodies and kinds, the nearest one's depth beyond the side, the farthest point of any over the
 * hole's span), mm. */
interface SideReading { passed: number; beside: number; nearestMm: number; farthestMm: number; faces: Set<string> }

type P3 = [number, number, number];

/** `poly` clipped to where `sign * p[k] <= limit`. */
function clipPoly(poly: P3[], k: number, sign: number, limit: number): P3[] {
  const out: P3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const dp = sign * p[k] - limit;
    const dq = sign * q[k] - limit;
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const t = dp / (dp - dq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])]);
    }
  }
  return out;
}

/**
 * The faces of `bodies` round a hole of half-extents `half` (its width, its height) in the face's frame (`toFace`: the
 * build frame to the face's), over the cutter's run `run` along its axis, one reading a side (`SIDES`). A triangle is
 * on a side where part of it stands over the hole's span and run, beyond the side by no more than the floor; it is a
 * face the cutter passes through where its normal is nearest the axis, and bounds a sliver where its normal is nearest
 * that side's way out from the hole.
 */
function readSides(bodies: readonly BodyFaces[], toFace: THREE.Matrix4, half: readonly [number, number], run: readonly [number, number]): SideReading[] {
  const e = toFace.elements;
  const readings: SideReading[] = SIDES.map(() => ({ passed: 0, beside: 0, nearestMm: Infinity, farthestMm: -Infinity, faces: new Set<string>() }));
  const reach = [half[0] + SLIVER_FLOOR_MM, half[1] + SLIVER_FLOOR_MM];
  for (const body of bodies) {
    const { verts, tris } = body;
    const at = (i: number): P3 => {
      const x = verts[3 * i], y = verts[3 * i + 1], z = verts[3 * i + 2];
      return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    };
    for (let t = 0; t < tris.length; t += 3) {
      const tri: P3[] = [at(tris[t]), at(tris[t + 1]), at(tris[t + 2])];
      const outside = (k: number, lo: number, hi: number) => tri.every((p) => p[k] < lo) || tri.every((p) => p[k] > hi);
      if (outside(0, -reach[0], reach[0]) || outside(1, -reach[1], reach[1]) || outside(2, run[0], run[1])) continue;
      const [a, b, c] = tri;
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const k = Math.abs(n[2]) >= Math.abs(n[0]) && Math.abs(n[2]) >= Math.abs(n[1]) ? 2 : Math.abs(n[1]) >= Math.abs(n[0]) ? 1 : 0;
      SIDES.forEach((s, si) => {
        const j = 1 - s.axis;
        const span = clipPoly(clipPoly(clipPoly(clipPoly(tri, j, 1, half[j]), j, -1, half[j]), 2, 1, run[1]), 2, -1, -run[0]);
        if (span.length === 0) return;
        const slab = clipPoly(clipPoly(span, s.axis, -s.sign, -half[s.axis]), s.axis, s.sign, half[s.axis] + SLIVER_FLOOR_MM);
        if (slab.length === 0) return;
        const r = readings[si];
        if (k === 2) { r.passed += 1; return; }
        if (k !== s.axis || Math.sign(n[k]) !== s.sign) return;
        r.beside += 1;
        r.nearestMm = Math.min(r.nearestMm, ...slab.map((p) => s.sign * p[s.axis] - half[s.axis]));
        r.farthestMm = Math.max(r.farthestMm, ...span.map((p) => s.sign * p[s.axis] - half[s.axis]));
        r.faces.add(`${body.name} ${faceKindOf(verts, tris, t)}`);
      });
    }
  }
  return readings;
}

/** A triangle named by how it lies in the build frame: a top, an underside, or a side face. */
function faceKindOf(verts: Float32Array, tris: Uint32Array, t: number): string {
  const p = (i: number) => new THREE.Vector3(verts[3 * tris[t + i]], verts[3 * tris[t + i] + 1], verts[3 * tris[t + i] + 2]);
  const a = p(0);
  const nz = new THREE.Vector3().crossVectors(p(1).sub(a), p(2).sub(a)).normalize().z;
  return nz >= LEVEL_FACE_MIN_COS ? 'top' : nz <= -LEVEL_FACE_MIN_COS ? 'underside' : 'side face';
}

/** The hole's section grown on each side `grow` names (mm past the hole's side there, 0 for none): the side's whole
 * span carried out from the hole's centre to the grown depth, the other sides as declared. */
function grownSectionOf(mf: ManifoldToplevel, section: CrossSection, half: readonly [number, number], grow: readonly number[], keep: <T extends { delete(): void }>(x: T) => T): CrossSection {
  let out = section;
  SIDES.forEach((s, si) => {
    if (grow[si] <= 0) return;
    const depth = half[s.axis] + grow[si];
    const j = 1 - s.axis;
    const size: Vec2 = s.axis === 0 ? [depth, 2 * half[j]] : [2 * half[j], depth];
    const lo: Vec2 = s.axis === 0 ? [s.sign > 0 ? 0 : -depth, -half[j]] : [-half[j], s.sign > 0 ? 0 : -depth];
    out = keep(out.add(keep(keep(mf.CrossSection.square(size)).translate(lo))));
  });
  return out;
}

/** The line's account of the sliver rule on one hole: each side's faces, and what the hole swallowed. */
function sliverText(read: readonly string[], readings: readonly SideReading[], grow: readonly number[]): string {
  const sides = SIDES.map((s, si) => {
    const r = readings[si];
    return r.beside
      ? `${s.name} ${[...r.faces].join(', ')} ${r.nearestMm.toFixed(2)} mm beyond the hole: grown ${grow[si].toFixed(2)} mm`
      : `${s.name} none beside (${r.passed} passed through)`;
  });
  const swallowed = grow.some((g) => g > 0);
  return `the sliver rule read ${read.join(' and ')} within ${SLIVER_FLOOR_MM.toFixed(2)} mm of the hole's sides: ${sides.join('; ')}: ${swallowed ? 'swallowed' : 'nothing swallowed'}`;
}

/**
 * THE CUTTERS of `openings` (see the header), the part standing at `pose` (the build frame), read against the case
 * `walls` (the build frame) on `at`. `name`: the bar's name for the part. Never throws on the part: a cutter that
 * cannot be built is the bar's line.
 */
export function cuttersOf(
  mf: ManifoldToplevel, walls: Manifold, openings: readonly MountOpening[], pose: THREE.Matrix4, at: CutterCase, name: string,
): CutterResult {
  if (openings.length === 0) return { cutter: null, lines: [], misfit: null };
  const handles: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T): T => { handles.push(x); return x; };
  const cutters: Manifold[] = [];
  const lines: string[] = [];
  const notCut: string[] = [];
  try {
    const bodies = caseBodiesOf(mf, walls, at, keep);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new THREE.Vector3(
      k & 1 ? bodies.box.max[0] : bodies.box.min[0], k & 2 ? bodies.box.max[1] : bodies.box.min[1], k & 4 ? bodies.box.max[2] : bodies.box.min[2],
    ));
    let wallsFaces: BodyFaces | null = null;
    let plateFaces: BodyFaces | null = null;
    for (const o of openings) {
      const local = faceFrameOf(o);
      const toBuild = pose.clone().multiply(local);
      const start = new THREE.Vector3(0, 0, -o.holeStartBehindFaceMm).applyMatrix4(toBuild);
      const axis = new THREE.Vector3(0, 0, 1).transformDirection(toBuild);
      const reach = Math.max(o.holeStartBehindFaceMm, ...corners.map((c) => c.clone().sub(start).dot(axis)));
      const lengthMm = reach + CUTTER_PAST_CASE_MM;
      const toBuildMat = Array.from(toBuild.elements) as unknown as Mat4;
      const cutterOf = (section: CrossSection): Manifold => keep(keep(keep(section.extrude(lengthMm)).translate([0, 0, -o.holeStartBehindFaceMm])).transform(toBuildMat));
      const section = sectionOf(mf, o.profile, keep);
      let cutter = cutterOf(section);
      let inWalls = overlapMm3(cutter, walls);
      let inPlate = bodies.plate ? overlapMm3(cutter, bodies.plate) : 0;
      let inBaseplate = bodies.baseplate ? overlapMm3(cutter, bodies.baseplate) : 0;
      const what = `${name} ${o.name}: the ${o.profile.type} cutter, ${profileText(o.profile)}, about the connector's ${o.shellMm[0].toFixed(2)} x ${o.shellMm[1].toFixed(2)}`;
      if (inBaseplate > MEETS_MIN_MM3) {
        notCut.push(`${o.name} passes through the baseplate`);
        continue;
      }
      if (inWalls <= MEETS_MIN_MM3 && inPlate <= MEETS_MIN_MM3) {
        notCut.push(`${o.name} meets no case body`);
        continue;
      }
      // The sliver rule on the bodies the cutter cuts as posed.
      const read: string[] = [];
      const cut: BodyFaces[] = [];
      if (inWalls > MEETS_MIN_MM3) { wallsFaces ??= bodyFacesOf("the walls'", walls); cut.push(wallsFaces); read.push('the walls'); }
      if (bodies.plate && inPlate > MEETS_MIN_MM3) { plateFaces ??= bodyFacesOf("the faceplate's", bodies.plate); cut.push(plateFaces); read.push('the faceplate'); }
      const c = o.profile.clearanceMm;
      const half: [number, number] = o.profile.shape === 'round'
        ? [o.profile.sizeMm[0] / 2 + c, o.profile.sizeMm[0] / 2 + c]
        : [o.profile.sizeMm[0] / 2 + c, o.profile.sizeMm[1] / 2 + c];
      const readings = readSides(cut, toBuild.clone().invert(), half, [-o.holeStartBehindFaceMm, lengthMm - o.holeStartBehindFaceMm]);
      const grow = readings.map((r) => (r.beside ? r.farthestMm + SLIVER_FLOOR_MM : 0));
      const sliver = sliverText(read, readings, grow);
      if (grow.some((g) => g > 0)) {
        cutter = cutterOf(grownSectionOf(mf, section, half, grow, keep));
        inWalls = overlapMm3(cutter, walls);
        inPlate = bodies.plate ? overlapMm3(cutter, bodies.plate) : 0;
        inBaseplate = bodies.baseplate ? overlapMm3(cutter, bodies.baseplate) : 0;
        if (inBaseplate > MEETS_MIN_MM3) {
          notCut.push(`${o.name} would grow through the baseplate to swallow a sliver`);
          continue;
        }
      }
      cutters.push(cutter);
      lines.push(`mount cut ${what}, from ${o.holeStartBehindFaceMm.toFixed(2)} mm behind the face out through all, ${(lengthMm - o.holeStartBehindFaceMm).toFixed(1)} mm past the face; it takes ${inWalls.toFixed(1)} mm3 of the walls${bodies.plate ? ` and ${inPlate.toFixed(1)} mm3 over the faceplate's underside` : ''}; ${sliver}`);
    }
    const misfit = notCut.length ? `${name}: its cutter${notCut.length > 1 ? 's' : ''} not cut (${notCut.join('; ')})` : null;
    if (cutters.length === 0) return { cutter: null, lines, misfit };
    return { cutter: mf.Manifold.union(cutters), lines, misfit };
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    return { cutter: null, lines: [], misfit: `${name}: its cutter could not be built (${why})` };
  } finally {
    disposeAll(...handles);
  }
}
