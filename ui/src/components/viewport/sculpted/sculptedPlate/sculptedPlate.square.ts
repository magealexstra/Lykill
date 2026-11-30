/**
 * sculptedPlate.square.ts -- Square the Top: ONE BAR, AS CLOSE AS THE MESH ALLOWS. On a flat board curved by the well pose (never a generator board; the caller
 * decides), in the frame the plate is built in (the hand's, the tent taken out).
 *
 * THE GROUPS (`placeTheBars`), by finger: the pinkies (`pi` and every `xpi...`), ring with middle, the
 * pointers (`po` and every `xpo...`); multi-key columns only, a run of neighbouring columns of one group
 * (a one-key column is in no group and in no centre; one between two columns of a group splits it).
 *
 * THE SECTIONS, one per group: a solid box, the wall thickness deep (along the columns), its switch standard's band tall
 * (`BAR_BAND_MM`: MX 4.70, Choc 2.20, KS33 3.00), its long axis on the frame's x, from the outer top corner of the group's first
 * column to the outer top corner of its last, roll zero, PITCHED by the Bar Pitch slider plus the bar's Fine Tune offset (never
 * read from the sockets; 0 is level in the hand's frame, the bar tilts with the board). A section's place is its LINE (its
 * near face at mid height, in plan, `line` mm beyond the frame's origin along "beyond") and its HEIGHT (its centre's z).
 *
 * ITS CLOSEST SOUND LINE at a height (`soundLine`): from the web minimum (`SOCKET_WEB_MIN_MM`, 1.2 mm) beyond the group's
 * furthest top edge, slid out in plan until the section is SOUND there: the skin it would get (the placement's `read`: the
 * group's far top and bottom edges, the top sockets' far corners as the zipped columns leave them AFTER THE MATRIX LEAN
 * (the bars are placed on the matrix as built: the skin's corners and the reach read where `matrixLeanPairs` leans them), mapped and skinned as
 * `skinToTheBar` maps and skins them, its ends tilted to the columns' corners as the skin tilts them, THE FRONT PAIRS
 * LEANED, below, each band one more row, `sculptedPlate.square.rows.ts`) keeps the web minimum at every pair (read at the
 * pairs alone, a prediction that places the section: the bar is told of the skin as built, the whole of it read once on
 * the plate, `barSkinReadings`), the section's body (read as the box, untilted) keeps the web minimum from
 * every top socket's body (`boxDistance`), and, with a Pocket Slope cap, no skin edge rises
 * from a top to the bar steeper than the cap. Found numerically, the cheapest condition first and each from where the
 * one before it holds: the bodies' gap (a box), the rows lying flat in plan with no pair leaned (`rowsFit`), then the
 * skin with its pairs leaned; each stepped out, then bisected to a thousandth of a millimetre. THE BOUND: the search goes ONE KEY PITCH of the standard (`switchPitchMm`, along the columns) past its start and
 * no further.
 *
 * ITS CLOSEST SOUND PLACE asked at a height (`soundPlace`): its closest sound line there; when that height has none, the
 * nearest height within one key pitch that has one (stepped a millimetre at a time, up before down, then bisected), and
 * the section stands there. Why: a section well below a top whose far face is pitched toward the hand (a curled column's
 * top key) lays the skin's bottom sheet through that top's far top corner, and sliding out in plan does not part the
 * sheets (Astvaldr, the middle arc at -10: the pinkies' sheets 0.95 mm apart 60 mm out, 9.4 mm under their tops); a group
 * whose tops stand far apart in height (ring 14.90, middle 35.24 at +10) has no sound line at their midrange at all. A
 * section with no sound place within one key pitch in plan or in height is built at the bound at the height asked, and
 * `placeTheBars` names it in `issues` (the bar, its group, its travel and the conditions that did not clear) when it
 * reads unsound there as the bar is told (`readsSound`: its skin is told as built), which the plate hands the bar; the
 * build never stops for it.
 *
 * THE EASING (the Easing slider, `ease` 0 to 1), read on the top keys alone: at 0 each section at its own group's centre
 * height (the centre of the lowest and highest of its column tops, each top socket's far top edge midpoint) on its own
 * closest sound line; at 1 the ONE BAR: every section at the MIDRANGE height (of all multi-key column tops) on ONE line,
 * the largest closest sound line among the groups there; between, EQUAL SPEED: the slider sets a distance, at s percent
 * each section has travelled min(s / 100 x D_max, D_own) along the straight path (height and line together) from its own
 * place to the one bar, D_own its full travel, D_max the longest of the three; the pointers arrive early and wait. Each of
 * the three places (its own, the one bar's, the one it has travelled to) is its closest sound place at that height
 * (above): never closer than its closest sound line, and at the nearest height with one when that height has none.
 * FINE TUNE: each bar (pinky, middle, pointer) reads the card's easing, pitch and pocket slope plus its own offsets
 * (`SquareTopOptions.fine`), held in the card sliders' ranges.
 *
 * THE BANDS (`sculptedPlate.square.parts.ts`): a "neither" socket (a part set in the faceplate, or a key in no column and
 * no thumb row) above a group's top keys is taken in as a top: its band's corners in the reach, its body in the body gap,
 * and the section sound only where the skin takes the band as ONE MORE ROW between the tops and the bar
 * (`sculptedPlate.square.rows.ts`: its near face pairs with the tops before it, its outline toward the bar with the bar;
 * a band past a free end's column corner takes the bar past its furthest corner by the footer's reach, and the skin's
 * end runs along it; a band past an end stitched to the next group's bar is not taken, named). It is then
 * a body of the matrix, never a lone piece (the caller). ALL BARS MOVE
 * TOGETHER: a band beyond the bars as eased is taken first by the easing, every bar's raised by one share of the way from
 * its own to 100% (the least share that stands each bar past its bands, its closest sound line over its keys and bands
 * at its height); past the one bar, every bar moves out together by one amount, the most any stands short. No bar moves
 * alone. A section whose bands no place takes in even at the one bar moves no bar: they are named and stand under the
 * skin (`cutUnderBands`).
 *
 * THE PAIRS (`sculptedPlate.square.front.ts`, `sculptedPlate.square.rows.ts`): the bar takes its group's front face. Each
 * vertex of a row (each top socket's far top corner over its far bottom corner, in column order, and a band's corners)
 * and its place (on the bar, or on a band's near face) are a pair, leaned by the lean's own rule (the higher pushes its
 * head, the lower its foot) until the skin's web there is the web minimum, read on every reading of the skin, so the
 * place a section is given is the skin it gets; the bar carries no cap. A section eased or pushed past its closest sound
 * line keeps its height: its pairs lean for it. A pair its caps stop short leaves the section built where it stands; the
 * bar is told of its skin as built (`barSkinReadings`), never of the prediction.
 *
 * THE ORDER (the caller): the matrix pairs lean first (`matrixLeanPairs`, judged once on the matrix alone), the
 * sections are placed on those leaned corners (the reach and the predicted skin; the heights, the ends and the bodies'
 * gap read the tops as posed: a step's lean pushes two groups' facing corners into the column gap, and bars ending there
 * would meet), the pairs judged with them (`BarGroup.pairs`). The plate's lean then pushes the rows' vertices
 * as judged (`frontPushes`) and pairs the bars on x by position at each step between stitched groups, one join
 * (`barLeanPairs`); the skin pushes the places (`skinToTheBar`). The joins then lean corners the sections stand on, so the
 * caller reads each section again where it stands, on the lean as built (`held`: nothing moves), and names one that no
 * longer reads sound. A section is a body of the matrix with no cap
 * (`PlateSocket.blank`), placed with the sockets; the walls read it with the sockets.
 *
 * THE STITCHING (the caller, `sculptedPlate.build.ts`): the columns of a group zipped as any columns are, each group skinned to its
 * section (below), then the groups' outer columns zipped with their sections as their last stations (`joinColumns` with
 * the group as its piece), stitched and closed like any end socket: the chord closes the step between two sections' far
 * corners as it closes the step between two columns' ends; a one-key column joins as every other. The step closes as ONE join:
 * the two sections' facing ends meet as one in the lean (`LeanPair.meet`), each near corner taking the larger
 * of the two sections' pushes toward the columns, so the step's top and bottom strips start from one rung and never
 * from a sliver turned against the steeper skin.
 *
 * THE SKIN (`sculptedPlate.square.skin.ts`, per group once its columns are zipped): the rows laid in the soup, each row's
 * vertices to their places by the footer's mapping, one quad per row segment; THE ENDS TILTED: at a FREE end (no
 * group's bar stitched to it) the section's two bottom corners slide along it until the face closing that end lies flat
 * (`endSlide`); a STITCHED end is not slid, so the step between two bars keeps the lean its x pairs took. The search
 * reads the same skin. The plate's perimeter is then the sections' far faces, the steps between them and the outer sides.
 *
 * Pure: the soup is edited in place, nothing else. Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec3 } from 'manifold-3d';
import type { SwitchType } from '@/types/keyboardTypes';
import { switchPitchMm } from '@/data/keyPitch';
import { SOCKET_WEB_MIN_MM } from '../../shell/socketSolid/socketSolid.webMin';
import { webReadsShort } from '../../validation/clearanceReading';
import { anatomicalColumnFamily } from '../../fingerColumnTypes';
import { boxTemplate } from './sculptedPlate.band';
import { footprintOf, leanedLocal, type PlateLean } from './sculptedPlate.lean';
import { frontCapMm, frontLine, leanTheFront, type FrontPair } from './sculptedPlate.square.front';
import { bandsOverGroup, bandTakenLine, barBandsOf, type BarBand } from './sculptedPlate.square.parts';
import type { MatrixColumn, PlateSocket, SquareTopOptions } from './sculptedPlate.types';
import { SQUARE_BAR_LABELS, type SquareBarName } from '@/types/keyboardTypes.sculptedEdits';
import { type BodyBox, endSlide, boxDistance } from './sculptedPlate.square.measure';
import {
  bandLocal, bandSidesOf, layRows, lowerDir, planRows, pushesOf, rowPairs, rowsFit, upperDir,
  type BandCorner, type RowNode, type RowPair, type RowPushes, type RowsGeom, type RowsPlan,
} from './sculptedPlate.square.rows';

/** A line of `placeTheBars` for the collisions bar: its words and the bar it is about, by its key id (a body the
 * line names, so the bar's card names it; a bar's key id is its name, `barIdOf`). */
export interface BarIssue {
  message: string;
  keyIds: string[];
  /** The Fine Tune tab of the bar the line is about, on the line that offers the Ease the bar (`LineFix` `ease_bar`):
   * the bar read again after the joins leaned it. Absent on any other line. */
  bar?: SquareBarName;
}

/**
 * The bar's height by its first top socket's switch standard, mm: the band a socket of that standard stands in (the
 * blank sockets' scanned bands, which were these and nothing else: MX 4.70, Choc 2.20, One-for-All 3.00 for the KS33).
 */
const BAR_BAND_MM: Record<SwitchType, number> = { MX: 4.7, ChocV1: 2.2, ChocV2: 2.2, KS33: 3.0 };

/** An end of the group's front face: the top socket (`body`) whose outer far top corner it is, and that corner's local
 * x sign. */
export interface BarEnd { body: number; sx: number }

/** One finger group and its section (see the header). */
export interface BarGroup {
  bar: PlateSocket;
  /** The Fine Tune tab the bar answers to (`SquareFine`). */
  barName: SquareBarName;
  /** The section's index among the matrix sockets the caller builds with (appended after them, in order). */
  barI: number;
  /** The group's columns (indices into the caller's columns), in order. */
  cols: number[];
  /** The group's top sockets, in column order. */
  tops: number[];
  /** The group's first and last column's outer far top corners. */
  ends: [BarEnd, BarEnd];
  /** The section's local x sign at its first end. */
  aSide: number;
  /** Whether each end (first, last) is stitched to the next group's section by the zipper. */
  zipped: [boolean, boolean];
  /** The bands over the group's keys, as indices among the matrix sockets the caller builds with (`SquareTop.parts`
   * appended after the sections, in order). */
  bands: number[];
  /** The bands its skin takes as rows, in the rows' order (`rows`' band indices), as indices among those sockets: all of
   * `bands` when the bars took them in, else none (the skin refuses them, `refusedWhy`). */
  rowBands: number[];
  /** Why the bars could not take the group's bands in; null when they did or there are none. */
  refusedWhy: string | null;
  /** Where the section was placed: its line beyond the tops (plan, mm) and its height (its centre's z). */
  line: number;
  z: number;
  /** Whether it read sound there on the matrix as the placement read it (the matrix pairs' lean alone, `readsSound`). */
  sound: boolean;
  /** The front face's chain: each vertex's top socket and far corner's local x sign, in order. */
  chain: BarEnd[];
  /** The skin's rows (`sculptedPlate.square.rows.ts`), its pairs as placed (`leanTheFront`), each named, and their
   * pushes: the caller pushes the vertices (`frontPushes`), the skin the places. */
  rows: RowsPlan;
  pairs: (FrontPair & { name: string })[];
  pushes: RowPushes;
}

/** The sections placed: the groups in column order, each column's group (-1: in none), the sign of "beyond" on the
 * frame's y. */
export interface SquareTop {
  groups: BarGroup[];
  colGroup: number[];
  sgn: number;
  /** The bands the bars took in (their key ids), in the order the caller appends them to the matrix sockets after the
   * sections: bodies of the matrix and no lone piece. */
  parts: string[];
}

export const axisOf = (m: THREE.Matrix4, k: 0 | 1 | 2): THREE.Vector3 => new THREE.Vector3().setFromMatrixColumn(m, k).normalize();
export const at = (m: THREE.Matrix4, x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
/** A point of a socket's box (local x, y, z) where the matrix lean has it (the bars read the matrix as built). */
const leanedAt = (s: PlateSocket, lean: PlateLean, x: number, y: number, z: number): THREE.Vector3 => at(s.worldMatrix, ...leanedLocal(lean, s.keyId, [x, y, z]));
/** A socket's far top corner on its x side `sx`, where its pose has it, or, with `lean`, where the matrix lean has it. */
const farCorner = (s: PlateSocket, sx: number, lean: PlateLean | null = null): THREE.Vector3 => (lean
  ? leanedAt(s, lean, sx * s.tpl.halfX, s.tpl.halfY, 0) : at(s.worldMatrix, sx * s.tpl.halfX, s.tpl.halfY, 0));
/** The centre of the lowest and the highest (not the median, which sits below most of the tops). */
const midrange = (xs: number[]): number => (Math.min(...xs) + Math.max(...xs)) / 2;
export const f2 = (x: number): string => x.toFixed(2);
const f1 = (x: number): string => x.toFixed(1);
export const p1 = (p: Vec3): string => `(${p.map((x) => x.toFixed(1)).join(', ')})`;
export const v3 = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];

/** A column's finger group (the header's three). */
function groupOf(c: MatrixColumn): string {
  const f = anatomicalColumnFamily(c.column);
  return f === 'pinky' ? 'the pinkies' : f === 'pointer' ? 'the pointers' : 'ring and middle';
}
/** A column's bar, the Fine Tune tab it answers to. */
function barOf(c: MatrixColumn): SquareBarName {
  const f = anatomicalColumnFamily(c.column);
  return f === 'pinky' ? 'pinky' : f === 'pointer' ? 'pointer' : 'middle';
}
/** The key id of the bar of run `gi` among `runs` (column indices into `cols`): its name, its Fine Tune tab's label
 * (`SQUARE_BAR_LABELS`), so every line that names the bar says which tab moves it. A second run of one finger (a
 * one-key column splitting the group) answers to the same tab and is numbered on, its key id kept unique. */
function barIdOf(runs: readonly number[][], gi: number, cols: MatrixColumn[]): string {
  const name = barOf(cols[runs[gi][0]]);
  const before = runs.slice(0, gi).filter((r) => barOf(cols[r[0]]) === name).length;
  return before ? `${SQUARE_BAR_LABELS[name]} ${before + 1}` : SQUARE_BAR_LABELS[name];
}
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
/** The pocket slope slider's range, degrees: 90 is no cap (the card's own, `SwitchPlateSubtab`). */
const SLOPE_MIN_DEG = 20, SLOPE_MAX_DEG = 90, PITCH_LIMIT_DEG = 30;

/** A top socket's height: its far top edge midpoint's z. */
const topZ = (s: PlateSocket): number => at(s.worldMatrix, 0, s.tpl.halfY, 0).z;

function bodyBox(m: THREE.Matrix4, hx: number, hy: number, depth: number): BodyBox {
  const c: THREE.Vector3[] = [];
  for (const z of [-depth, 0]) for (const y of [-hy, hy]) for (const x of [-hx, hx]) c.push(at(m, x, y, z));
  return { m, inv: m.clone().invert(), hx, hy, depth, c };
}

/** A section's predicted skin and clearance (see the header): the least web of its rows' pairs (the skin read at its
 * pairs alone), where and at which pair, its steepest rise from the front face to the section (rad), and the section
 * body's least gap to the top sockets' and taken bands' bodies. */
interface SectionReading {
  thinMm: number; thinAt: Vec3; thinKeys: string; riseRad: number; bodyMm: number; bodyKey: string;
  /** Why the skin cannot take its bands as rows there (`planRows`, `rowsFit`); null when it takes every band. */
  unfit: string | null;
  /** The rows' pairs as leaned there (`leanTheFront`), in `rowPairs`' order, and their pushes. */
  front: FrontPair[];
  pushes: RowPushes;
}
/** A section's closest sound place (`soundPlace`): its line and height, and whether it is sound there. */
interface Place { line: number; z: number; found: boolean }
/** The section's span along the frame's x: its first and last end, its half length, its centre, its local x sign at
 * its first end. */
interface Span { xA: number; xB: number; halfX: number; xc: number; aSide: number }
/** A section's search (see the header) over its top keys and some bands: their reach and the furthest of them, the
 * section's span, its rows and their pairs (each named), the bands as rows, the section's placement at a place, the
 * reading at a place, the closest sound line at a height and the closest sound place asked at a height. */
interface Search {
  reach: number;
  furthest: string;
  span: Span;
  plan: RowsPlan;
  names: string[];
  bands: PlateSocket[];
  matrixAt: (line: number, z: number) => THREE.Matrix4;
  read: (line: number, z: number) => SectionReading;
  soundLine: (z: number) => { line: number; found: boolean };
  soundPlace: (z: number) => Place;
}
/** Whether a section reads sound as the bar is told: its body's gap keeps the web minimum (to 0.1 mm, `webReadsShort`),
 * no skin edge rises past the pocket slope cap (`cap`, rad; null: none), and the skin takes its bands as rows. Its
 * skin's web is not read here: the predicted skin places the section (`skinSound`), and the bar's one word on the skin
 * is the skin as built (`barSkinReadings`), the solid that prints. */
const readsSound = (r: SectionReading, cap: number | null): boolean => !webReadsShort(r.bodyMm) && (cap === null || r.riseRad <= cap) && r.unfit === null;

/** Which conditions of `readsSound` a reading of a section does not clear, in words. */
function whyNotSound(r: SectionReading, cap: number | null, slopeDeg: number): string {
  const web = f2(SOCKET_WEB_MIN_MM);
  const why = [
    ...(webReadsShort(r.bodyMm) ? [`the bar's body ${f2(r.bodyMm)} mm from ${r.bodyKey}'s, under the ${web} mm web minimum`] : []),
    ...(cap !== null && r.riseRad > cap ? [`the skin rising ${f2((r.riseRad * 180) / Math.PI)} deg from a top, over the ${f2(slopeDeg)} deg pocket slope cap`] : []),
    ...(r.unfit !== null ? [r.unfit] : []),
  ];
  return why.length ? why.join('; ') : 'every condition clears only past the bound';
}

/** The lift's search steps before it is bisected (THE BANDS). */
const LIFT_STEPS = 20;
/** The closest sound line is bisected to this, mm (a numerical precision: the line is read to a thousandth). */
const LINE_TOLERANCE_MM = 1e-3;

/** The sections for the matrix `sockets` in `cols` (see the header), appended after them in group order; null with the
 * reason when there is no multi-key column. `lean` is the matrix pairs' lean
 * (`matrixLeanPairs`), already judged: every top corner the sections read is where that lean has it. `parts` are the
 * half's "neither" sockets as posed: a group takes in each band above its keys as it takes in a top socket (THE BANDS).
 * `issues` names, for the bar, each section with no sound place, each band the bars cannot take in and each band past
 * their reach. */
export function placeTheBars(
  sockets: PlateSocket[], cols: MatrixColumn[], opts: SquareTopOptions, lean: PlateLean, parts: readonly PlateSocket[],
  held: SquareTop | null = null,
): { square: SquareTop | null; log: string[]; issues: BarIssue[] } {
  const { depthMm, ease } = opts;
  const multi = cols.map((_, j) => j).filter((j) => cols[j].sockets.length >= 2);
  if (!multi.length) return { square: null, log: ['square the top: no multi-key column, no bar'], issues: [] };
  const allTops = multi.map((j) => sockets[cols[j].sockets[0]]);
  const first = allTops[0], last = allTops[allTops.length - 1];
  const band = BAR_BAND_MM[first.switchType];
  const sgn = Math.sign(allTops.reduce((acc, s) => acc + axisOf(s.worldMatrix, 1).y, 0)) || 1;
  // the board's column order along x: each group's first end is its outer corner that way
  const dir = Math.sign(last.worldPosition.x - first.worldPosition.x) || 1;
  const outer = (t: number, away: number): BarEnd => ({ body: t, sx: farCorner(sockets[t], -1).x * away > farCorner(sockets[t], 1).x * away ? -1 : 1 });
  const runs: number[][] = [];
  for (const j of multi) {
    const run = runs.at(-1);
    if (run && run[run.length - 1] === j - 1 && groupOf(cols[j - 1]) === groupOf(cols[j])) run.push(j);
    else runs.push([j]);
  }
  const zBoard = midrange(allTops.map(topZ));
  // THE BOUND: a section's search for its closest sound line goes one key pitch along the columns, no further
  const pitchMm = switchPitchMm(first.switchType).y;
  const halfY = depthMm / 2;
  const topBoxes = allTops.map((t) => bodyBox(t.worldMatrix, t.tpl.halfX, t.tpl.halfY, t.tpl.depth));
  const bands = barBandsOf(parts, sgn);

  const sections = runs.map((run, gi) => {
    const tops = run.map((j) => cols[j].sockets[0]);
    const ts = tops.map((t) => sockets[t]);
    // THE BAR'S OWN READS, the card's values plus its Fine Tune offsets, held in the card sliders' ranges: the easing
    // percent, the pitch (x along the frame's x, signed so the frame stays right-handed, y beyond and pitched up, z the
    // normal of that), the pocket slope cap (90: none)
    const barName = barOf(cols[run[0]]), barId = barIdOf(runs, gi, cols);
    const off = opts.fine[barName];
    const easeAsked = opts.ease * 100 + off.easePct, pitchAsked = opts.pitchDeg + off.pitchDeg, slopeAsked = (opts.pocketSlopeDeg ?? SLOPE_MAX_DEG) + off.slopeDeg;
    const easePct = clamp(easeAsked, 0, 100);
    const pitchDeg = clamp(pitchAsked, -PITCH_LIMIT_DEG, PITCH_LIMIT_DEG);
    const slopeDeg = clamp(slopeAsked, SLOPE_MIN_DEG, SLOPE_MAX_DEG);
    // each sum a limit held, named for the bar: the card's value plus the Fine Tune offset, and where it was held
    const held_: string[] = [];
    const holdNote = (what: string, card: number, offset: number, asked: number, kept: number, unit: string): void => {
      if (f1(asked) !== f1(kept)) held_.push(`the ${what} asked ${f1(asked)}${unit} (the card's ${f1(card)}${unit} plus the ${SQUARE_BAR_LABELS[barName]}'s Fine Tune ${f1(offset)}${unit}) is held at ${f1(kept)}${unit}, the slider's limit`);
    };
    holdNote('easing', opts.ease * 100, off.easePct, easeAsked, easePct, '%');
    holdNote('pitch', opts.pitchDeg, off.pitchDeg, pitchAsked, pitchDeg, ' deg');
    holdNote('pocket slope', opts.pocketSlopeDeg ?? SLOPE_MAX_DEG, off.slopeDeg, slopeAsked, slopeDeg, ' deg');
    const pitch = (pitchDeg * Math.PI) / 180;
    const cap = slopeDeg >= SLOPE_MAX_DEG ? null : (slopeDeg * Math.PI) / 180;
    const yAxis = new THREE.Vector3(0, sgn * Math.cos(pitch), Math.sin(pitch));
    const zAxis = new THREE.Vector3(0, -sgn * Math.sin(pitch), Math.cos(pitch));
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(sgn, 0, 0), yAxis, zAxis);
    // the bar's length, its local x in the frame
    const exBar: Vec3 = [sgn, 0, 0];
    let keysReach = -Infinity, keysFurthest = ts[0].keyId;
    for (const s of ts) for (const sx of [-1, 1]) {
      const r = farCorner(s, sx, lean).y * sgn;
      if (r > keysReach) { keysReach = r; keysFurthest = s.keyId; }
    }
    const ends: [BarEnd, BarEnd] = [outer(tops[0], -dir), outer(tops[tops.length - 1], dir)];
    const xA = farCorner(sockets[ends[0].body], ends[0].sx).x, xB = farCorner(sockets[ends[1].body], ends[1].sx).x;
    // the bands above the keys, within the search's bound
    const over = bandsOverGroup(bands, xA, xB, keysReach, keysReach + SOCKET_WEB_MIN_MM + pitchMm);
    const zOwn = midrange(ts.map(topZ));
    // each end stitched to the next group's bar (the column beyond it multi-key, so in a group): its bar end is not slid
    const zipped = [run[0] - 1, run[run.length - 1] + 1].map((j) => j >= 0 && j < cols.length && cols[j].sockets.length >= 2);
    // THE FRONT FACE (`sculptedPlate.square.front.ts`): its vertices in column order, each top socket's two far corners
    // (the top chain over the bottom chain), where the matrix lean has them, each pushed out along its far side by its
    // pair's push (the head when the vertex is the higher of its pair, else the foot), read off its local corner
    const verts = ts.flatMap((s, k) => [-1, 1].map((sx) => ({ k, sx, x: farCorner(s, sx, lean).x * dir })).sort((p, q) => p.x - q.x));
    const cornerAt = (i: number, top: boolean, push: number): Vec3 => {
      const s = ts[verts[i].k];
      const l = leanedLocal(lean, s.keyId, [verts[i].sx * s.tpl.halfX, s.tpl.halfY, top ? 0 : -s.tpl.depth]);
      return v3(at(s.worldMatrix, l[0], s.tpl.halfY + Math.max(l[1] - s.tpl.halfY, push), l[2]));
    };
    const outOf = verts.map((v) => v3(axisOf(ts[v.k].worldMatrix, 1)));
    const barIn = v3(yAxis.clone().negate());
    // THE SEARCH over the top keys and the bands `taken` (none: the keys alone): their reach, their bodies, and the
    // bands as rows of the skin (`sculptedPlate.square.rows.ts`)
    const searchOver = (taken: readonly BarBand[]): Search => {
      let reach = keysReach, furthest = keysFurthest;
      for (const b of taken) if (b.reach > reach) { reach = b.reach; furthest = b.s.keyId; }
      const bodies = [...topBoxes.map((box, k) => ({ box, id: allTops[k].keyId })),
        ...taken.map((b) => ({ box: bodyBox(b.s.worldMatrix, b.s.tpl.halfX, b.s.tpl.halfY, b.s.tpl.depth), id: b.s.keyId }))];
      // THE ROWS: each band one more row between the tops and the bar. A band past a free end's column corner takes the
      // bar past its furthest corner by the footer's reach (the bar's depth: the distance the mapping pushes a vertex out
      // by), so the skin's end runs from the band's near corner to the bar's end clear of the band's side; a band past an
      // end stitched to the next group's bar is not taken (the bar would reach into that bar)
      const bandSocks = taken.map((b) => b.s);
      const sides = bandSocks.map((s) => bandSidesOf(s, sgn, dir));
      const uOf = (k: number, c: BandCorner): number => at(bandSocks[k].worldMatrix, ...bandLocal(bandSocks[k], sides[k], c, true)).x * dir;
      const planned0 = planRows(verts.map((v) => v.x), bandSocks.map((_, k): [number, number] => [uOf(k, 'nl'), uOf(k, 'nr')]), bandSocks.map((s) => s.keyId), sides);
      const pastEnd = 'plan' in planned0 ? ([0, 1] as const).map((e) => { const F = planned0.plan.F, nd = F[e === 0 ? 0 : F.length - 1]; return 'band' in nd ? nd.band : -1; }) : [-1, -1];
      const stitched = pastEnd.findIndex((k, e) => k >= 0 && zipped[e]);
      const planned: { plan: RowsPlan } | { why: string } = stitched < 0 ? planned0
        : { why: `${bandSocks[pastEnd[stitched]].keyId}'s band stands past the group's ${stitched === 0 ? 'first' : 'last'} column corner, at the end stitched to the next group's bar: the bar would reach past the band into that bar` };
      const plan = 'plan' in planned ? planned.plan : (planRows(verts.map((v) => v.x), [], [], []) as { plan: RowsPlan }).plan;
      const rowBands = 'plan' in planned ? bandSocks : [];
      const pairs = rowPairs(plan);
      const nodeName = (nd: RowNode): string => ('top' in nd ? `${ts[verts[nd.top].k].keyId} ${verts[nd.top].sx > 0 ? '+' : '-'}x` : `${rowBands[nd.band].keyId} ${nd.c}`);
      const names = pairs.map((p) => `${nodeName(p.node)} to ${p.row < 0 ? 'the bar' : `${rowBands[plan.unders[p.row].band].keyId}'s near face`}`);
      const us = [xA * dir, xB * dir, ...taken.flatMap((b) => [...b.corners, ...b.foot].map((c) => c.x * dir))];
      const past = (e: 0 | 1): number => (rowBands.length && pastEnd[e] >= 0 ? depthMm : 0);
      const uLo = rowBands.length ? Math.min(...us) - past(0) : xA * dir, uHi = rowBands.length ? Math.max(...us) + past(1) : xB * dir;
      const span: Span = { xA: uLo * dir, xB: uHi * dir, halfX: (uHi - uLo) / 2, xc: ((uLo + uHi) / 2) * dir, aSide: Math.sign((uLo * dir - ((uLo + uHi) / 2) * dir) * sgn) || -1 };
      const { halfX, xc, aSide } = span;
      // the section with its near face, at mid height, `line` beyond (plan) and its centre at height `z`
      const matrixAt = (line: number, z: number): THREE.Matrix4 => {
        const centre = new THREE.Vector3(xc, sgn * line + sgn * Math.cos(pitch) * halfY, z);
        return basis.clone().setPosition(centre.addScaledVector(zAxis, band / 2));
      };
      // the skin's rows with the section placed by `m` and the pairs' pushes `L` in (`layRows`): the bar's near end
      // corners, its near bottom end corners slid as the skin slides them (`endSlide`, on the bar row's end vertices; a
      // plane running along the bar slides nothing here and stops the skin, `skinToTheBar`)
      const geom = (m: THREE.Matrix4): RowsGeom => ({
        chainAt: cornerAt, bands: rowBands, barIn, sgn, reach: depthMm,
        barEdges: (tp, bt) => {
          const nt: [Vec3, Vec3] = [v3(at(m, aSide * halfX, -halfY, 0)), v3(at(m, -aSide * halfX, -halfY, 0))];
          const nb = ([0, 1] as const).map((k): Vec3 => {
            const q = v3(at(m, (k === 0 ? aSide : -aSide) * halfX, -halfY, -band));
            const d = zipped[k] ? 0 : endSlide(tp[k], bt[k], nt[k], q, exBar) ?? 0;
            return [q[0] + d * exBar[0], q[1] + d * exBar[1], q[2] + d * exBar[2]];
          }) as [Vec3, Vec3];
          return { nt, nb };
        },
      });
      const lay = (m: THREE.Matrix4) => (L: number[], higher: boolean[]) => {
        const pushes = pushesOf(plan, pairs, L, higher, verts.length);
        return { rows: layRows(plan, geom(m), pushes), pushes };
      };
      type Laid = ReturnType<ReturnType<typeof lay>>;
      const rowOf = (R: Laid, i: number) => ({ r: R.rows[pairs[i].row + 1], j: pairs[i].j });
      const upperBand = (p: RowPair): number | null => (p.row < 0 ? null : plan.unders[p.row].band);
      const zOf = (s: PlateSocket): THREE.Vector3 => axisOf(s.worldMatrix, 2);
      const upOf = pairs.map((p) => {
        const ub = upperBand(p);
        return v3(('top' in p.node ? zOf(ts[verts[p.node.top].k]) : zOf(rowBands[p.node.band])).add(ub === null ? zAxis : zOf(rowBands[ub])).normalize());
      });
      // the higher head's room over the lower (`frontCapMm`): the upper's (the bar's or a band's) over the vertex's
      // socket, or the vertex's over the upper, none carried over another body's top in plan; and the lower foot's room:
      // no push carries a foot past its pair's other foot in plan
      const prints = [...sockets.map(footprintOf), ...rowBands.map(footprintOf)];
      const footRoom = (f: Vec3, o: Vec3, d: Vec3): number => {
        const dd = d[0] * d[0] + d[1] * d[1];
        return dd < 1e-12 ? Infinity : Math.max(0, ((o[0] - f[0]) * d[0] + (o[1] - f[1]) * d[1]) / dd);
      };
      const capOf = (i: number, upperHigher: boolean, R: Laid): number => {
        const p = pairs[i], { r, j } = rowOf(R, i), ub = upperBand(p);
        const gap = (r.P[j][1] - r.top[j][1]) * sgn;
        const lowerSock = 'top' in p.node ? ts[verts[p.node.top].k] : rowBands[p.node.band];
        const lowerPrint = 'top' in p.node ? tops[verts[p.node.top].k] : sockets.length + p.node.band;
        const dLow = lowerDir(p, plan, rowBands, (k) => outOf[k]), dUp = upperDir(p, plan, rowBands, barIn);
        if (upperHigher) return Math.min(frontCapMm(r.P[j], dUp, lowerSock, gap, ub === null ? prints : prints.filter((_, k) => k !== sockets.length + ub)), footRoom(r.bot[j], r.Q[j], dLow));
        return Math.min(frontCapMm(r.top[j], dLow, ub === null ? { halfY } : rowBands[ub], gap, prints.filter((_, k) => k !== lowerPrint)), footRoom(r.Q[j], r.bot[j], dUp));
      };
      const rowNames = ['bar row', ...plan.unders.map((u) => `${rowBands[u.band].keyId}'s row`)];
      const read = (line: number, z: number): SectionReading => {
        const m = matrixAt(line, z);
        const { pairs: leaned, rows: R } = leanTheFront(pairs.length, lay(m), rowOf, (i) => upOf[i], capOf);
        const least = leaned.reduce((k, p, i) => (p.webMm < leaned[k].webMm ? i : k), 0);
        const { r: lr, j: lj } = rowOf(R, least);
        const barRow = R.rows[0];
        const riseRad = Math.max(...barRow.top.map((t, i) => Math.atan2(barRow.P[i][2] - t[2], Math.hypot(barRow.P[i][0] - t[0], barRow.P[i][1] - t[1]))));
        const bb = bodyBox(m, halfX, halfY, band);
        let bodyMm = Infinity, bodyKey = '-';
        for (const { box, id } of bodies) { const d = boxDistance(bb, box); if (d < bodyMm) { bodyMm = d; bodyKey = id; } }
        const why = 'why' in planned ? planned.why : rowsFit(R.rows, rowNames);
        return {
          thinMm: leaned[least].webMm, thinAt: lr.top[lj], thinKeys: names[least], riseRad, bodyMm, bodyKey,
          unfit: why === null ? null : `the skin cannot take its bands as rows: ${why}`, front: leaned, pushes: R.pushes,
        };
      };
      // sound: the bodies' gap (a box, cheap) and the skin with its pairs leaned
      const bodiesClear = (line: number, z: number): boolean => {
        const bb = bodyBox(matrixAt(line, z), halfX, halfY, band);
        return bodies.every(({ box }) => boxDistance(bb, box) >= SOCKET_WEB_MIN_MM);
      };
      // the rows lie in plan as one skin with no pair leaned (`rowsFit`, cheap): a lean pushes the vertices out and the
      // places in, so rows that fold unleaned fold leaned
      const liesFlat = (line: number, z: number): boolean => 'plan' in planned
        && rowsFit(lay(matrixAt(line, z))(pairs.map(() => 0), pairs.map(() => false)).rows, rowNames) === null;
      const skinSound = (line: number, z: number): boolean => {
        const r = read(line, z);
        return r.thinMm >= SOCKET_WEB_MIN_MM && r.bodyMm >= SOCKET_WEB_MIN_MM && (cap === null || r.riseRad <= cap) && r.unfit === null;
      };
      // the closest sound line at height `z`: from the web minimum beyond the furthest top, stepped out, then bisected;
      // never past the bound (one key pitch beyond the start), where a section with none stops. The first line the bodies
      // clear is found first (the box alone), and the skin read only from there on: the first sound line is the first the
      // skin is sound at past it
      const start = reach + SOCKET_WEB_MIN_MM;
      const bound = start + pitchMm;
      const firstFrom = (from: number, ok: (line: number) => boolean): { line: number; found: boolean } => {
        if (ok(from)) return { line: from, found: true };
        let lo = from, step = 0.5;
        let hi = Math.min(lo + step, bound);
        while (!ok(hi)) {
          if (!(hi < bound)) return { line: bound, found: false }; // not below the bound, or not a number: stop
          lo = hi;
          step *= 2;
          hi = Math.min(lo + step, bound);
        }
        while (hi - lo > LINE_TOLERANCE_MM) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
        return { line: hi, found: true };
      };
      const lines = new Map<number, { line: number; found: boolean }>();
      const soundLine = (z: number): { line: number; found: boolean } => {
        const known = lines.get(z);
        if (known) return known;
        const found = lineAt(z);
        lines.set(z, found);
        return found;
      };
      const lineAt = (z: number): { line: number; found: boolean } => {
        const clear = firstFrom(start, (l) => bodiesClear(l, z));
        const fit = clear.found ? firstFrom(clear.line, (l) => liesFlat(l, z)) : clear;
        return fit.found ? firstFrom(fit.line, (l) => skinSound(l, z)) : fit;
      };
      // THE CLOSEST SOUND PLACE asked at height `z`: its closest sound line there; with none within the bound, the
      // nearest height within one key pitch of `z` that has one (stepped a millimetre at a time, up before down, then
      // bisected), and its closest sound line there; with none there either, the asked height at the bound, not found
      const soundPlace = (z: number): Place => {
        const here = soundLine(z);
        if (here.found) return { ...here, z };
        for (let k = 1; k <= Math.ceil(pitchMm); k++) {
          for (const way of [1, -1]) {
            const dz = way * Math.min(k, pitchMm);
            if (!soundLine(z + dz).found) continue;
            let lo = way * Math.min(k - 1, pitchMm), hi = dz;
            for (let it = 0; it < 12; it++) { const mid = (lo + hi) / 2; if (soundLine(z + mid).found) hi = mid; else lo = mid; }
            return { ...soundLine(z + hi), z: z + hi };
          }
        }
        return { ...here, z };
      };
      return { reach, furthest, span, plan, names, bands: rowBands, matrixAt, read, soundLine, soundPlace };
    };
    const keys = searchOver([]);
    const all = over.taken.length ? searchOver(over.taken) : keys;
    return { gi, run, tops, ts, verts, over, ends, zOwn, keys, all, barId, easePct, pitch, pitchDeg, slopeDeg, cap, heldNotes: held_, barName };
  });

  // THE SECTIONS AS PLACED, READ AGAIN (`held`): each section read where it stands, on the lean the caller now holds, and
  // named when it reads unsound there; no section moves and nothing else is read.
  if (held) {
    const again: BarIssue[] = [];
    for (const s of sections) {
      const g = held.groups[s.gi];
      const r = (g.rowBands.length ? s.all : s.keys).read(g.line, g.z);
      if (readsSound(r, s.cap) || !g.sound) continue;
      again.push({ keyIds: [g.bar.keyId], bar: g.barName, message: `square the top: ${g.bar.keyId} (${groupOf(cols[s.run[0]])}) is not sound once the joins have leaned the corners it was placed on, ${f2(g.line - s.keys.reach)} mm past its tops at height ${f2(g.z)}: ${whyNotSound(r, s.cap, s.slopeDeg)}` });
    }
    return { square: held, log: [], issues: again };
  }

  // THE EASING, EQUAL SPEED, read on the top keys alone: at 0 each section on its own place (its closest sound place at
  // its own height); at 100 the ONE BAR (the midrange height, the largest closest sound line there). The slider sets a
  // DISTANCE: at s percent each section has travelled min(s / 100 x D_max, D_own) along the straight path (height and
  // plan together) from its own place to the one bar, D_own its full travel and D_max the longest of the three, so every
  // section moves the same millimetres per percent and stops when it arrives. Then its closest sound place at that
  // height: never closer than its closest sound line, and at the nearest height that has one when that height has none.
  const atMid = sections.map((s) => s.keys.soundPlace(zBoard));
  const oneLine = Math.max(...atMid.map((r) => r.line));
  const widest = sections[atMid.findIndex((r) => r.line === oneLine)];
  const owns = sections.map((s) => s.keys.soundPlace(s.zOwn));
  const travel = owns.map((own) => Math.hypot(oneLine - own.line, zBoard - own.z));
  const longest = Math.max(...travel);
  // a section's place with every bar's easing raised `lift` of the way from its own to 100%
  const placeAt = (s: (typeof sections)[number], lift: number) => {
    const pct = s.easePct + (100 - s.easePct) * lift;
    const own = owns[s.gi], dOwn = travel[s.gi];
    const went = Math.min((pct / 100) * longest, dOwn);
    const frac = dOwn > 1e-9 ? went / dOwn : 1;
    const asked = own.z + (zBoard - own.z) * frac;
    const here = s.keys.soundPlace(asked);
    return { pct, went, dOwn, asked, here, z: here.z, line: Math.max(own.line + (oneLine - own.line) * frac, here.line) };
  };
  // THE BANDS: how far a section's place stands short of its bands (0 with none, or past them): its closest sound line
  // over its keys and its bands at the place's own height (`soundLine`: the bar keeps its height, so a line found at
  // another height is not one it can take), its line less the place's; not found when none stands within the bound
  const shortOf = (s: (typeof sections)[number], p: { line: number; z: number }): { mm: number; need: number; found: boolean } => {
    if (!s.over.taken.length) return { mm: 0, need: p.line, found: true };
    const need = s.all.soundLine(p.z);
    return { mm: Math.max(0, need.line - p.line), need: need.line, found: need.found };
  };
  // a section whose bands no place takes in even at the one bar moves no bar: its bands stand under its skin, named
  const atOneBar = sections.map((s) => shortOf(s, placeAt(s, 1)));
  const withBands = sections.filter((s) => s.over.taken.length && atOneBar[s.gi].found);
  const shortAt = (lift: number): boolean => withBands.some((s) => shortOf(s, placeAt(s, lift)).mm > 0);
  // the least lift that stands every bar past its bands (stepped, then bisected); none below 100%: the one bar
  let lift = 0;
  if (withBands.length && shortAt(0)) {
    let lo = 0, hi = 1, cleared = false;
    for (let k = 1; k <= LIFT_STEPS && !cleared; k++) {
      const t = k / LIFT_STEPS;
      if (shortAt(t)) lo = t; else { hi = t; cleared = true; }
    }
    if (cleared) for (let it = 0; it < 16; it++) { const mid = (lo + hi) / 2; if (shortAt(mid)) lo = mid; else hi = mid; }
    lift = hi;
  }
  const placed = sections.map((s) => placeAt(s, lift));
  const shorts = sections.map((s) => shortOf(s, placed[s.gi]));
  // past the one bar: every bar out by the one amount, the most any bar stands short of its bands
  const push = lift === 1 ? Math.max(0, ...withBands.map((s) => shorts[s.gi].mm)) : 0;
  const colGroup = cols.map(() => -1);
  const groups: BarGroup[] = [];
  const log: string[] = [];
  const farY: number[] = [], centreZ: number[] = [];
  // the sections with no sound place within one key pitch (in plan and in height), and the bands the bars cannot take
  // in: built at the bound, named for the bar
  const issues: BarIssue[] = [];
  // the bands taken in, each once, in the order the caller appends them after the sections
  const partIds = [...new Set(sections.flatMap((s) => s.over.taken.map((b) => b.s.keyId)))];
  sections.forEach((s) => {
    const own = owns[s.gi];
    const { pct, went, dOwn, asked, here } = placed[s.gi];
    const line = placed[s.gi].line + push;
    const taking = withBands.includes(s);
    const search = taking ? s.all : s.keys;
    const z = here.z;
    const sp = search.span;
    const m = search.matrixAt(line, z);
    const r = search.read(line, z);
    const tpl = boxTemplate(sp.halfX, halfY, band, `the bar ${f2(2 * sp.halfX)} x ${f2(depthMm)} x ${f2(band)}`);
    const corners = (zl: number): PlateSocket['topCollar'] => [at(m, -sp.halfX, -halfY, zl), at(m, sp.halfX, -halfY, zl), at(m, sp.halfX, halfY, zl), at(m, -sp.halfX, halfY, zl)];
    const bar: PlateSocket = {
      keyId: s.barId,
      isThumb: false,
      worldPosition: new THREE.Vector3().setFromMatrixPosition(m),
      worldRotation: new THREE.Euler().setFromRotationMatrix(m, first.worldRotation.order),
      worldMatrix: m,
      topCollar: corners(0),
      botCollar: corners(-band),
      switchType: first.switchType,
      tpl,
      blank: true,
    };
    const name = groupOf(cols[s.run[0]]);
    for (const j of s.run) colGroup[j] = s.gi;
    // a group whose bands no place takes in: they stand under the skin, named
    const refusedWhy = s.over.taken.length && !taking ? ((): string => {
      const one = s.all.read(atOneBar[s.gi].need, placeAt(s, 1).z);
      return `square the top: ${bar.keyId} (${name}) cannot take in ${s.over.taken.map((b) => b.s.keyId).join(', ')}: even at the one bar no place within one key pitch past ${s.all.furthest}, in plan or in height, stands the bar past ${s.over.taken.length === 1 ? 'it' : 'them'} soundly `
        + `(at the bound: ${[...(one.thinMm < SOCKET_WEB_MIN_MM ? [`the skin ${f2(one.thinMm)} mm thin at ${p1(one.thinAt)} (${one.thinKeys})`] : []), ...(one.bodyMm < SOCKET_WEB_MIN_MM ? [`the bar's body ${f2(one.bodyMm)} mm from ${one.bodyKey}'s`] : []), ...(one.unfit !== null ? [one.unfit] : [])].join('; ') || 'every condition clears only past the bound'}); `
        + `no bar moves for ${s.over.taken.length === 1 ? 'it' : 'them'}, and ${s.over.taken.length === 1 ? 'it stands' : 'they stand'} under the skin`;
    })() : null;
    const bandIdx = s.over.taken.map((b) => sockets.length + sections.length + partIds.indexOf(b.s.keyId));
    groups.push({ bar, barName: s.barName, barI: sockets.length + s.gi, cols: s.run, tops: s.tops, ends: s.ends, aSide: sp.aSide, zipped: [false, false],
      bands: bandIdx, rowBands: taking ? bandIdx : [], refusedWhy, line, z, sound: readsSound(r, s.cap),
      chain: s.verts.map((v) => ({ body: s.tops[v.k], sx: v.sx })),
      rows: search.plan, pairs: r.front.map((p, i) => ({ ...p, name: search.names[i] })), pushes: r.pushes });
    farY.push(sgn * (line + Math.cos(s.pitch) * 2 * halfY));
    centreZ.push(z);
    const past = (l: number): string => `${f2(l - s.keys.reach)}${l === s.keys.reach + SOCKET_WEB_MIN_MM ? ' (the web minimum)' : ''}`;
    // a place: its line past the tops, its height when the asked one had no sound line, or that none was found
    const pl = (x: Place, zAsked: number): string => `${past(x.line)}${x.z !== zAsked ? ` at height ${f2(x.z)} (${f2(x.z - zAsked)} from the asked ${f2(zAsked)}, which has none)` : ''}`
      + `${x.found ? '' : ` NO SOUND PLACE within one key pitch (${f2(pitchMm)} mm) in plan or in height, at the bound`}`;
    // which of the conditions did not clear where a search stopped
    const whyNot = (): string => whyNotSound(r, s.cap, s.slopeDeg);
    // The bar's verdict reads the webs to 0.1 mm (`webReadsShort`); the search above aims at the minimum exactly, so a place
    // it did not find can still read sound, and then the log alone says it.
    const sound = readsSound(r, s.cap);
    const aboutBar = (message: string): BarIssue => ({ message, keyIds: [bar.keyId] });
    for (const note of s.heldNotes) issues.push(aboutBar(`square the top: ${bar.keyId} (${name}): ${note}`));
    if (!here.found && !sound) {
      issues.push(aboutBar(`square the top: ${bar.keyId} (${name}, ${s.run.map((j) => cols[j].column).join(' ')}) has no sound place within one key pitch, built at the bound: `
        + `${past(line)} mm past ${s.keys.furthest}'s top edge at height ${f2(z)} `
        + `(midrange ${f2(zBoard)}), easing ${f2(pct)}% travelled ${f2(went)} of ${f2(dOwn)} mm; there ${whyNot()}`));
    }
    if (here.found && !sound) {
      issues.push(aboutBar(`square the top: ${bar.keyId} (${name}) is not sound where it stands, ${past(line)} mm past its tops at height ${f2(z)}, built there: ${whyNot()}`));
    }
    if (refusedWhy) issues.push(aboutBar(refusedWhy));
    log.push(`square the top: ${bar.keyId} (${name}, ${s.run.map((j) => cols[j].column).join(' ')}), ${f2(2 * sp.halfX)} x ${f2(depthMm)} x ${f2(band)} (the ${first.switchType} band), x ${f2(sp.xA)} to ${f2(sp.xB)} (${sockets[s.ends[0].body].keyId} to ${sockets[s.ends[1].body].keyId}${search.bands.length ? ', reaching its bands' : ''}); `
      + `height ${f2(s.zOwn)} own, ${f2(z)} here (midrange ${f2(zBoard)}), easing ${f2(s.easePct)}%${lift > 0 ? ` raised to ${f2(pct)}%` : ''} travelled ${f2(went)} of ${f2(dOwn)} mm (the longest ${f2(longest)})${push > 0 ? `, then out ${f2(push)} mm with every bar` : ''}, pitch ${f2(s.pitchDeg)} deg, pocket slope ${s.slopeDeg >= SLOPE_MAX_DEG ? 'no cap' : `${f2(s.slopeDeg)} deg`}; its closest sound place past ${s.keys.furthest}'s top edge, mm: ${pl(own, s.zOwn)} at its own height, ${pl(atMid[s.gi], zBoard)} at the midrange, ${pl(here, asked)} here; `
      + `placed ${past(line)} mm past its tops (line ${f2(sgn * line)}); ${frontLine(r.front, search.names)}, steepest rise ${f2((r.riseRad * 180) / Math.PI)} deg, body gap ${f2(r.bodyMm)} (${r.bodyKey}); `
      + `bands taken in: ${s.over.taken.length ? `${s.over.taken.map((b) => bandTakenLine(b, sgn, farY[farY.length - 1])).join('; ')}; ${taking ? `its closest sound line past them here ${past(shorts[s.gi].need)}; ${r.unfit ?? `the skin takes each as a row (${search.plan.unders.map((u) => `${search.bands[u.band].keyId} before ${s.ts[s.verts[u.from].k].keyId} to ${s.ts[s.verts[u.to].k].keyId}`).join(', ')})`}` : 'no place takes them in (above)'}` : 'none'}`);
    for (const b of s.over.out) {
      issues.push(aboutBar(`square the top: ${b.s.keyId}'s nearest corner stands ${f2(b.nearest - s.keys.reach)} mm past ${bar.keyId}'s top keys (${name}), past the bars' reach `
        + `(the web minimum and one ${f2(pitchMm)} mm pitch): the bar does not take it in, the web ties it in`));
    }
  });
  const seen = new Set(sections.flatMap((s) => [...s.over.taken, ...s.over.out].map((b) => b.s.keyId)));
  for (const b of bands) if (!seen.has(b.s.keyId)) log.push(`square the top: ${b.s.keyId} stands above no group's top keys: the bars do not take it in`);
  // an end is stitched to a section when the column beyond it is another group's
  for (const g of groups) {
    const a = g.cols[0] - 1, b = g.cols[g.cols.length - 1] + 1;
    g.zipped = [a >= 0 && colGroup[a] >= 0, b < cols.length && colGroup[b] >= 0];
  }
  const steps = groups.slice(0, -1).map((g, gi) => (g.zipped[1] && groups[gi + 1].zipped[0]
    ? `${g.bar.keyId}/${groups[gi + 1].bar.keyId} far faces ${f2(Math.abs(farY[gi + 1] - farY[gi]))} mm apart in plan, centres ${f2(centreZ[gi + 1] - centreZ[gi])} mm in height` : null)).filter((x): x is string => x !== null);
  log.push(...issues.map((issue) => issue.message));
  const bandsLine = withBands.length
    ? `the bands taken in (${withBands.flatMap((s) => s.over.taken.map((b) => b.s.keyId)).join(', ')}) raised every bar's easing ${f2(lift * 100)}% of the way to the one bar (${sections.map((s) => `${s.barId} ${f2(s.easePct)} to ${f2(placed[s.gi].pct)}%`).join(', ')}), then every bar out ${f2(push)} mm together`
    : 'no band taken in';
  log.push(`square the top: ${groups.length} sections, easing ${f2(ease * 100)}%, pitch ${f2(opts.pitchDeg)} deg, pocket slope ${opts.pocketSlopeDeg === null ? 'no cap' : `${f2(opts.pocketSlopeDeg)} deg`}; the one line ${f2(sgn * oneLine)} (the largest need at the midrange: ${widest.barId}); ${bandsLine}; the steps between sections: ${steps.length ? steps.join('; ') : 'none'}`);
  return { square: { groups, colGroup, sgn, parts: partIds }, log, issues };
}
