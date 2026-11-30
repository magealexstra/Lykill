/**
 * Align: the pure maths of the Align buttons (Left, Right, Top, Bottom, Centre, Distribute, Step). Every move is in
 * the board's own plan axes (x right, y up): never along a fitted line. A key's rotation is never changed; only its
 * x and y (and, for the Step and Distribute of a thumb key, its height) come back.
 *
 *  - LEFT / RIGHT / TOP / BOTTOM read CAP EDGES. A cap is `unitWidth x unitHeight` at the pitch minus the standard cap
 *    gap, in the key's own rotation; its extent in the board axes is that rectangle's. Every key's cap edge on the
 *    button's side goes onto the extreme key's edge, moving in x (Left, Right) or y (Top, Bottom) alone. A 1.25u cap
 *    and a 1u cap come out flush on the side; same-width keys come out centre-aligned.
 *  - CENTRE puts every centre onto the centre key's line, across the set's run (the set's middle key by extent along
 *    the run; an even count takes the lower of the two middle ones).
 *  - DISTRIBUTE keeps the two end keys and gives the keys between EQUAL GAPS between caps along the run, each keeping
 *    its offset across it. The run is the board axis its fitted line lies within `RUN_AXIS_SNAP_DEG` of (a column with
 *    one key out is still a column), else the fitted line itself (a thumb cluster's diagonal). With heights (a thumb
 *    key in the welled view) the keys between also take even steps of height between the two ends.
 *  - STEP keeps the two end keys and gives the keys between even steps of height between them, in run order.
 *  - PACK re-spaces along the set's fitted line: the extreme key stays and the rest are re-spaced at the standard
 *    spacing along the line, each keeping its offset across it. It is what an edge button does when its axis lies
 *    ALONG the run (Top and Bottom on a column, Left and Right on a row; edges along the run would fold the set onto
 *    one key), in every view, but never on a free group of thumb keys (`AlignContext.edgesPack`: there every edge lines the cap
 *    edges up on its own axis; a thumb row is a line and packs), and what the matrix scope's Top and Bottom do to every column. The
 *    spacing is between FOOTPRINTS with each key's rotation counted RELATIVE TO THE LINE: the centre distance of two
 *    neighbours is the larger of (the two caps' half extents along the line plus the standard cap gap) and (the two
 *    socket squares' half extents plus `SOCKET_WEB_MIN_MM`). Two 1u MX keys standing square to the line come out
 *    19.05 apart.
 *
 *  - A FACEPLATE PART in the set (`AlignKey.band`) is read by its band in place of a cap: the edges and Distribute take
 *    the band's extent, and a pack spaces a pair with a part in it by THE GAP RULE: the part's band, `PART_GAP_MM`,
 *    then the neighbour's footprint, a key's cell (its key units at the pitch) or another part's band. A pair of keys is
 *    spaced as above.
 *
 * A set's RUN is its best-fit line through the keys' centres, read for which way it lies (closer to vertical or to
 * horizontal: the axis Centre lines up across), for the order of the keys along it, for Distribute's direction and
 * for a pack's.
 *
 * Pure: no store, no viewport. Strictly zero emojis. 100% strict TypeScript.
 */

import { switchGeometrySpecOf } from '@/data/switchGeometry';
import type { SwitchType } from '@/types/keyboardTypes';
import { SOCKET_WEB_MIN_MM } from '@/components/viewport/shell/socketSolid/socketSolid.webMin';
import { PitchMm } from '@/data/keyPitch.footprints';
import { BUILD_TOLERANCE_MM } from '@/data/printFigures';

export type AlignEdge = 'left' | 'right' | 'top' | 'bottom';

/** Every Align button. */
export type AlignOp = AlignEdge | 'centre' | 'distribute' | 'step';

/** A board axis: 'y' is vertical (a column), 'x' horizontal (a row). */
export type RunAxis = 'x' | 'y';

/**
 * A key's own axes read in the board's plan: `a` its local x (the cap's width) and `b` its local y (the cap's
 * height), each as the (x, y) of the unit vector. A key standing flat in the plane has them from its rotation alone;
 * a posed key's carry its tilt too.
 */
interface PlanAxes {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

/** What the maths reads of a key: its place in the board's plan, its rotation, its size in key units. */
export interface AlignKey {
  id: string;
  x: number;
  y: number;
  /** The key's height along the normal it is stepped on (a thumb key of the welled view); absent where height is not Align's. */
  z?: number;
  rotationDeg: number;
  unitWidth: number;
  unitHeight: number;
  /** The key's axes in the plan; absent: those of `rotationDeg`. */
  plan?: PlanAxes;
  /** Set on a FACEPLATE PART in the set: its band's width (along its own x) and height (along its y). The part's size in
   * the plan is this band, not a cap, and its spacing is THE GAP RULE (`PART_GAP_MM`); its `unitWidth` and `unitHeight` are
   * not read. Absent on a key. */
  band?: { widthMm: number; heightMm: number };
}

/** The new places of keys by id: only `x` and `y`; a coordinate that does not move keeps its exact value. */
export type AlignPositions = Record<string, { x: number; y: number }>;

/** What an Align comes to: the keys' new places and, where the op sets heights, their new heights; or why it cannot. */
export type AlignOutcome = { positions: AlignPositions; heights: Record<string, number> } | { refused: string };

/** Whether the edge buttons pack a set (`AlignContext.edgesPack`): a set that is a line (`run` given by a row or column
 * scope) always does; a free group (no `run`) does unless it holds thumb keys. */
export const edgesPackOf = (run: RunAxis | null, thumbKeys: number): boolean => run !== null || thumbKeys === 0;

/** What an Align reads besides the keys. */
export interface AlignContext {
  switchType: SwitchType;
  /** The board's pitch rule (`boardPitchMm`). */
  pitch: PitchMm;
  /** The run of a set whose centres give no direction (a column scope's 'y', a row scope's 'x'). */
  fallback: RunAxis;
  /** Distribute also steps the heights of the keys between the ends (a thumb key in the welled view). */
  heights: boolean;
  /** An edge button whose axis lies along the run packs the set. False for a free group of thumb keys: every edge button lines
   * the cap edges up on its own axis alone, so a group of keys on a cluster turned on the board is never packed along a fitted line. */
  edgesPack: boolean;
}

/**
 * A set's run line: through the centroid (`cx`, `cy`) along the unit `u`, with `n` the unit across it. A
 * vertical run has `u` toward +y (Top) and `n` toward +x (Right); a horizontal run `u` toward +x (Right) and
 * `n` toward +y (Top). `angleDeg` is the rotation of a key standing square to the line.
 */
interface RunLine {
  cx: number;
  cy: number;
  ux: number;
  uy: number;
  nx: number;
  ny: number;
  vertical: boolean;
  angleDeg: number;
}

/**
 * The standard cap gap by switch family: MX the 18.0 mm cap base (`validation/keycapGeometry.ts`) leaving 1.05 on its
 * 19.05 pitch (the KS-33 alike: MX pitch, XDA cap); Choc its 17.5 x 16.5 cap base leaving 0.5. The pitch itself is the caller's (`boardPitchMm`, the one
 * rule shared with a new key's seat). The socket square comes from the registry (`flangeWidthXMm` x `flangeLengthYMm`).
 */
const capGapOf = (switchType: SwitchType): number => (switchType === 'MX' || switchType === 'KS33' ? 1.05 : 0.5);

/** Millimetres to a thousandth, so a move adds no float noise. */
const trim = (v: number): number => Math.round(v * 1000) / 1000;

/** A direction component this close to zero is zero: a line on a board axis moves keys on that axis only. */
const AXIS_SNAP = 1e-12;

/** Half the projection of a `w` x `h` rectangle turned `deg` degrees (from the line) onto the line. */
function halfExtentAlong(w: number, h: number, deg: number, vertical: boolean): number {
  const r = (deg * Math.PI) / 180;
  const c = Math.abs(Math.cos(r));
  const s = Math.abs(Math.sin(r));
  return vertical ? (s * w + c * h) / 2 : (c * w + s * h) / 2;
}

/** The room between a faceplate part's band and its neighbour's footprint, mm: THE GAP RULE, the printed-part figure. */
const PART_GAP_MM = BUILD_TOLERANCE_MM;

/** The half extent along the unit (`ux`, `uy`) in the plan of a `w` x `h` rectangle in the key's own axes. */
function rectHalfAlong(k: AlignKey, w: number, h: number, ux: number, uy: number): number {
  const r = (k.rotationDeg * Math.PI) / 180;
  const a = k.plan ?? { ax: Math.cos(r), ay: Math.sin(r), bx: -Math.sin(r), by: Math.cos(r) };
  return (Math.abs(ux * a.ax + uy * a.ay) * w + Math.abs(ux * a.bx + uy * a.by) * h) / 2;
}

/** The half extent of `k` along the unit (`ux`, `uy`) in the plan: a key's cap rectangle in its own axes, a part's band. */
function capHalfAlong(k: AlignKey, switchType: SwitchType, pitch: PitchMm, ux: number, uy: number): number {
  if (k.band) return rectHalfAlong(k, k.band.widthMm, k.band.heightMm, ux, uy);
  const capGap = capGapOf(switchType);
  return rectHalfAlong(k, k.unitWidth * pitch.x - capGap, k.unitHeight * pitch.y - capGap, ux, uy);
}

/** Which board axis a set's extent is larger on (a tie reads as horizontal): the fallback when a fit has no direction. */
export function freeRunAxis(keys: readonly AlignKey[]): RunAxis {
  const xs = keys.map((k) => k.x);
  const ys = keys.map((k) => k.y);
  return Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 'x' : 'y';
}

/**
 * The run line of `keys`: the best-fit (total least squares) line through their centres. A set with no
 * direction (every centre in one spot, or spread alike every way) runs along `fallback`. `orient` forces the
 * line to read as vertical ('y') or horizontal ('x'); left out, the line's own direction decides.
 */
function runLineOf(keys: readonly AlignKey[], fallback: RunAxis, orient?: RunAxis): RunLine {
  const count = Math.max(keys.length, 1);
  const cx = keys.reduce((sum, k) => sum + k.x, 0) / count;
  const cy = keys.reduce((sum, k) => sum + k.y, 0) / count;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const k of keys) {
    sxx += (k.x - cx) ** 2;
    syy += (k.y - cy) ** 2;
    sxy += (k.x - cx) * (k.y - cy);
  }
  const spread = sxx + syy;
  let ux: number;
  let uy: number;
  if (spread === 0 || Math.hypot(sxx - syy, 2 * sxy) <= 1e-9 * spread) {
    [ux, uy] = fallback === 'y' ? [0, 1] : [1, 0];
  } else {
    const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    ux = Math.cos(theta);
    uy = Math.sin(theta);
    if (Math.abs(ux) < AXIS_SNAP) [ux, uy] = [0, Math.sign(uy)];
    if (Math.abs(uy) < AXIS_SNAP) [ux, uy] = [Math.sign(ux), 0];
  }
  const vertical = orient ? orient === 'y' : Math.abs(uy) > Math.abs(ux);
  if (vertical ? uy < 0 : ux < 0) {
    ux = -ux;
    uy = -uy;
  }
  const nx = vertical ? uy : -uy;
  const ny = vertical ? -ux : ux;
  const angleDeg = ((vertical ? Math.atan2(-ux, uy) : Math.atan2(uy, ux)) * 180) / Math.PI;
  return { cx, cy, ux, uy, nx, ny, vertical, angleDeg };
}

/** The packing distance (centre to centre) between two neighbours along `line`. */
function neighbourDistance(a: AlignKey, b: AlignKey, line: RunLine, switchType: SwitchType, pitch: PitchMm): number {
  const capGap = capGapOf(switchType);
  const spec = switchGeometrySpecOf(switchType);
  const turn = (k: AlignKey) => k.rotationDeg - line.angleDeg;
  // A pair with a part in it: THE GAP RULE. The part's band, then `PART_GAP_MM`, then the neighbour's footprint (a part's
  // band; a key's PLATE BOX, its switch's flange, as the plate reads it).
  if (a.band || b.band) {
    const footprint = (k: AlignKey) => (k.band
      ? halfExtentAlong(k.band.widthMm, k.band.heightMm, turn(k), line.vertical)
      : halfExtentAlong(spec.flangeWidthXMm, spec.flangeLengthYMm, turn(k), line.vertical));
    return footprint(a) + footprint(b) + PART_GAP_MM;
  }
  const cap = (k: AlignKey) => halfExtentAlong(
    k.unitWidth * pitch.x - capGap, k.unitHeight * pitch.y - capGap, turn(k), line.vertical,
  );
  const socket = (k: AlignKey) => halfExtentAlong(spec.flangeWidthXMm, spec.flangeLengthYMm, turn(k), line.vertical);
  return Math.max(cap(a) + cap(b) + capGap, socket(a) + socket(b) + SOCKET_WEB_MIN_MM);
}

/** `k` moved `d` mm along the unit (`vx`, `vy`); a coordinate that does not move keeps its exact value. */
function movedBy(k: AlignKey, d: number, vx: number, vy: number): { x: number; y: number } {
  return {
    x: d === 0 || vx === 0 ? k.x : trim(k.x + d * vx),
    y: d === 0 || vy === 0 ? k.y : trim(k.y + d * vy),
  };
}

/**
 * PACK along `runLine`: the farthest key toward the high end (`high`: Top of a vertical line, Right of a horizontal
 * one; else the other end) stays, the rest pack away from it at the standard spacing, each keeping its offset across.
 * A ROW (a horizontal run) packs along the board's X axis alone, whatever tilt a column stagger gives its fitted
 * line: the step is measured and applied in X, and each key keeps its own Y (so a row pack never undoes a
 * column pack). A column packs along its own fitted line.
 */
function packAlongRun(
  keys: readonly AlignKey[], runLine: RunLine, high: boolean, switchType: SwitchType, pitch: PitchMm,
): AlignPositions {
  const out: AlignPositions = {};
  if (keys.length < 2) return out;
  const line: RunLine = runLine.vertical ? runLine : { ...runLine, ux: 1, uy: 0, nx: 0, ny: 1, angleDeg: 0 };
  const t = (k: AlignKey) => (k.x - line.cx) * line.ux + (k.y - line.cy) * line.uy;
  const ordered = [...keys].sort((a, b) => (high ? t(b) - t(a) : t(a) - t(b)));
  const sign = high ? -1 : 1;
  let at = t(ordered[0]);
  out[ordered[0].id] = { x: ordered[0].x, y: ordered[0].y };
  for (let i = 1; i < ordered.length; i++) {
    at += sign * neighbourDistance(ordered[i - 1], ordered[i], line, switchType, pitch);
    out[ordered[i].id] = movedBy(ordered[i], at - t(ordered[i]), line.ux, line.uy);
  }
  return out;
}

/** Left, Right, Top or Bottom by cap edges: every key's cap edge on that side onto the extreme key's edge. */
function alignToEdge(keys: readonly AlignKey[], edge: AlignEdge, switchType: SwitchType, pitch: PitchMm): AlignPositions {
  const horizontal = edge === 'left' || edge === 'right';
  const low = edge === 'left' || edge === 'bottom';
  const reach = (k: AlignKey) => capHalfAlong(k, switchType, pitch, horizontal ? 1 : 0, horizontal ? 0 : 1);
  const along = (k: AlignKey) => (horizontal ? k.x : k.y);
  const edges = keys.map((k) => (low ? along(k) - reach(k) : along(k) + reach(k)));
  const target = low ? Math.min(...edges) : Math.max(...edges);
  const out: AlignPositions = {};
  for (const k of keys) {
    const at = trim(low ? target + reach(k) : target - reach(k));
    out[k.id] = horizontal ? { x: at, y: k.y } : { x: k.x, y: at };
  }
  return out;
}

/** A run's direction: the unit `u` (toward +y for a column, +x for a row) its keys are ordered and distributed along. */
interface RunDirection {
  ux: number;
  uy: number;
  /** Does the run lie closer to vertical (a column) than to horizontal? */
  vertical: boolean;
}

/** A run within this many degrees of a board axis lies on that axis: a column with one key out is not tilted. */
const RUN_AXIS_SNAP_DEG = 5;

/** The direction `line` is read along: its fitted line, or the board axis it lies within `RUN_AXIS_SNAP_DEG` of. */
function runDirectionOf(line: RunLine): RunDirection {
  const axis = line.vertical ? { ux: 0, uy: 1 } : { ux: 1, uy: 0 };
  const dot = Math.min(1, Math.abs(line.ux * axis.ux + line.uy * axis.uy));
  const onAxis = (Math.acos(dot) * 180) / Math.PI <= RUN_AXIS_SNAP_DEG;
  return onAxis ? { ...axis, vertical: line.vertical } : { ux: line.ux, uy: line.uy, vertical: line.vertical };
}

/** The keys in run order: ascending along the run. */
function inRunOrder(keys: readonly AlignKey[], run: RunDirection): AlignKey[] {
  return [...keys].sort((a, b) => (a.x - b.x) * run.ux + (a.y - b.y) * run.uy);
}

/** Centre: every key's centre, across the run, onto the centre key's (the lower of the two middle ones with an even count). */
function alignCentres(keys: readonly AlignKey[], run: RunDirection): AlignPositions {
  const ordered = inRunOrder(keys, run);
  const centre = ordered[Math.floor((ordered.length - 1) / 2)];
  const out: AlignPositions = {};
  for (const k of keys) out[k.id] = run.vertical ? { x: centre.x, y: k.y } : { x: k.x, y: centre.y };
  return out;
}

/** The heights of the keys between the two end keys of `ordered`, even steps from the first's to the last's. */
function steppedHeights(ordered: readonly AlignKey[]): Record<string, number> {
  const first = ordered[0].z ?? 0;
  const last = ordered[ordered.length - 1].z ?? 0;
  const out: Record<string, number> = {};
  for (let i = 1; i < ordered.length - 1; i++) out[ordered[i].id] = trim(first + ((last - first) * i) / (ordered.length - 1));
  return out;
}

/**
 * Distribute: the two end keys stay, the keys between take equal gaps between caps along the run (each keeps its
 * offset across it), and with `heights` even steps of height. A gap is the room between two caps' projections on the
 * run: a cap turned to the run projects wider than it stands, so the gaps may come out under zero where the caps still
 * clear each other; the same even gap is then kept.
 */
function distribute(
  keys: readonly AlignKey[], run: RunDirection, heights: boolean, switchType: SwitchType, pitch: PitchMm,
): AlignOutcome {
  const ordered = inRunOrder(keys, run);
  const reach = (k: AlignKey) => capHalfAlong(k, switchType, pitch, run.ux, run.uy);
  const along = (k: AlignKey) => k.x * run.ux + k.y * run.uy;
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const between = ordered.slice(1, -1);
  const room = along(last) - reach(last) - (along(first) + reach(first));
  const gap = (room - between.reduce((sum, k) => sum + 2 * reach(k), 0)) / (ordered.length - 1);
  const positions: AlignPositions = {};
  for (const k of keys) positions[k.id] = { x: k.x, y: k.y };
  let edge = along(first) + reach(first);
  for (const k of between) {
    const at = edge + gap + reach(k);
    positions[k.id] = movedBy(k, at - along(k), run.ux, run.uy);
    edge = at + reach(k);
  }
  return { positions, heights: heights ? steppedHeights(ordered) : {} };
}

/**
 * What an Align comes to for `keys` (two or more; Distribute and Step three): the new places by id and the new
 * heights where the op sets them. The edges and Centre move in x or y alone, Distribute along the run's axis, Step
 * moves nothing in the plan, a pack along the fitted line.
 */
export function alignOutcome(op: AlignOp, keys: readonly AlignKey[], ctx: AlignContext): AlignOutcome {
  const none = (positions: AlignPositions): AlignOutcome => ({ positions, heights: {} });
  const unmoved = (): AlignPositions => Object.fromEntries(keys.map((k) => [k.id, { x: k.x, y: k.y }]));
  const needed = op === 'distribute' || op === 'step' ? 3 : 2;
  if (keys.length < needed) return { refused: `${op === 'distribute' ? 'Distribute' : op === 'step' ? 'Step' : 'Align'} needs ${needed} or more keys.` };
  const line = runLineOf(keys, ctx.fallback);
  const run = runDirectionOf(line);
  switch (op) {
    // An edge button whose axis lies ALONG the set's run packs (edges along the run would fold the set onto one key:
    // Top on a column, Right on a row); one ACROSS the run lines the cap edges up, as every edge does where the set
    // does not pack (`edgesPack`).
    case 'left':
    case 'right':
      return none(ctx.edgesPack && !line.vertical
        ? packAlongRun(keys, line, op === 'right', ctx.switchType, ctx.pitch)
        : alignToEdge(keys, op, ctx.switchType, ctx.pitch));
    case 'top':
    case 'bottom':
      return none(ctx.edgesPack && line.vertical
        ? packAlongRun(keys, line, op === 'top', ctx.switchType, ctx.pitch)
        : alignToEdge(keys, op, ctx.switchType, ctx.pitch));
    case 'centre':
      return none(alignCentres(keys, run));
    case 'distribute':
      return distribute(keys, run, ctx.heights, ctx.switchType, ctx.pitch);
    case 'step':
      return { positions: unmoved(), heights: steppedHeights(inRunOrder(keys, run)) };
  }
}

/**
 * The matrix scope's per-line pack: `keys` (one column, `orient` 'y') packed along their own line from the high end
 * (Top) or the low end (Bottom).
 */
export function packLine(
  keys: readonly AlignKey[], orient: RunAxis, high: boolean, switchType: SwitchType, pitch: PitchMm,
): AlignPositions {
  return packAlongRun(keys, runLineOf(keys, orient, orient), high, switchType, pitch);
}
