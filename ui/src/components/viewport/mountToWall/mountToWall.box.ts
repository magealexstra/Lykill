/**
 * mountToWall.box.ts -- THE BOX EVERY PART CARRIES: its keep-out, the room the case makes for it and, on a PCB, what it
 * cuts. One box a part, declared with it; a part on a mount follows the PARENT's box.
 *
 * - THE BOX IS THE PART'S OUTLINE OFFSET BY ITS CLEARANCE, per face, as the part's `dimensions.json` declares them
 *   (`box.clearanceMm`: `sides` the model's two sides, `face` the end toward the wall, where the port is, `back` the
 *   inboard end, `below` under the part's main body, measured from the body's underside and never from its pins or pegs,
 *   `over` over its tallest component). The outline: the plan of the part's model in its model frame (`box.planMm`, a
 *   variant's over the part's) from its board's underside up to its tallest component (`pcb_thickness_mm` plus
 *   `componentHeightMm`, read off its model). THE TOP IS THE REAL BODY'S: `over` is 0 on every declared set (no
 *   margin), so the room keeps the body itself under the key keep-out and the bar reads the same top. A part on a mount
 *   is outlined by the body its folder declares behind the mount's end face (`WallPartMountSpec.bodyBoxMm`: the hull of
 *   the mount and the part on its seat), with the part's clearance. Every part folder declares its clearance (one
 *   that does not is named in the log at start and its box is named missing): the five figures are the Part fit card's,
 *   and no other figure stands in for them. A missing figure the box needs is named (`BoxOrMissing`), never stood in for. An instance's own clearance
 *   (`LykillPartFit.box`, `mountToWall.fit.ts`) moves the box's faces over the declared ones.
 * - CORNERS: the box as a solid (`boxSolid`) is the hull of one ellipsoid at each corner of the outline, its semi-axes
 *   the clearances of the three faces that meet there, so each face stands its own clearance off the outline and each
 *   corner is an arc of its clearances.
 * - THE RUN (`runSolid`): the box's section carried out along a measured mouth, through the wall: every face on the same
 *   clearance as the box's (Below among them: a larger Below cuts deeper, past the PCB's face), its four corners rounded by the radius its part declares.
 * - THE PARENT'S BOX (`parentBoxOf`): a part on a mount, its declared body offset by the part's clearance, less
 *   everything past the mount's END FACE (the seated frame's low z: there the mount is set into the wall, flush with
 *   its outside, so nothing is kept out beyond it); a part with no mount, its own box.
 * - THE SEAT BOX (`seatBoxOf`): the box a seat places (`mountToWall.seat.ts`), no clearance: a part on a mount, its
 *   mount's box; a part with no mount, its own outline. A part with no mount whose file lacks the outline's figures has
 *   no seat box: it is named in the bar (`usePartMountInputs`) and not seated.
 * - THE ROOM: the parent's box top, as posed, stands under every key keep-out tier over its plan footprint and under
 *   the plate there: where the room sets the floor, the box's top meets the lowest tier's bottom, with no warning
 *   (the bar's part body is the same box). Where it does not fit, the engine lowers its floor by the shortfall
 *   (`partRoomRaiseMm`, the boss raise's mechanism). The room is local: only the keys over the box. A part on both
 *   halves asks the room of its span
 *   (`roomBoxOf`: its box with its mirror about the seat point's line, `mountToWall.seat.ts`), so both halves ask the
 *   same; a half's own seat, its box alone.
 * - A PCB PART (`pcbPartBoxOf`): a part soldered on a PCB's face with no board or mount of its own, its box in the
 *   PCB frame from the PCB's face up (`mountToWall.pcbCut.ts` cuts the case by it).
 * - THE KEEP-OUT: the parent's box is the body a key's keep-out is checked against in the bar (`partBodiesOf`).
 * - WHAT A SCREW BOSS KEEPS OFF: a part on a mount, its BARE BODY placed at the seat (`bareBodyOf`: the mount's own box
 *   and the body its folder declares behind the end face, with no clearance, so a boss stands against the mount and
 *   merges with its arms, and never inside a body deeper than the mount, a power switch's); a part with no mount, its
 *   own box; and the band's section where the part is set in the wall (`sectionBodyOf`): a screw cannot stand where
 *   the cut is (`flatPartKeepOuts`). A mount's arms are not kept off: a boss merges with one.
 *
 * Pure.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import type { LykillPartEngine, LykillPartPlanSeat } from '@/types/lykillBoard';
import { PERIPHERAL_CATALOG } from '@/data/peripheralCatalog';
import { BUILD_TOLERANCE_MM } from '@/data/printFigures';
import { fitClearanceOf, fitOfEngine } from './mountToWall.fit';
import { mountPoseOf, partModelInMount, spanBoxOf } from './mountToWall.seat';
import type { MountHand, MountToWallInput, MountToWallReport, WallPartReports, SeatBoxMm } from './mountToWall.types';
import { partOptionOf } from '@/data/wallPartKinds';
import type { KeyBodyObb } from '../boardWellPose/boardWellPose.bodies';
import { turnedBoxOf, type WallPartMountSpec, type WallPartOption } from '@/data/wallParts';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import type { PartBoxMm } from '@/data/peripheralCatalog.part';
import { disposeAll } from '../shell/outline2d';
import { roundedRectOf } from './mountToWall.cutter';
import type { LykillBoxClearance, LykillPartFit } from '@/types/lykillBoard.partSeat';

/** A box as declared: the outline it offsets and its clearance. */
export interface DeclaredBox {
  outline: PartBoxMm;
  clearance: LykillBoxClearance;
}

/** A box, or the figure its file lacks. */
type BoxOrMissing = { box: DeclaredBox } | { missing: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const pairOf = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(finite);

/** A part's `dimensions.json` as the catalog holds it, its folder named for the bar, and the variant whose entry
 * holds its own figures. `null` where the catalog has no such folder. */
function partFileOf(option: WallPartOption & { partFolder?: string; pinHolesVariant?: string }): { dims: Record<string, unknown>; file: string; variant: Record<string, unknown> | null } | null {
  const fromMount = option.mount?.dimensionsPath.replace(/^\/assets\/peripherals\//, '').replace(/\/dimensions\.json$/, '');
  const folder = option.partFolder ?? fromMount;
  const dims = folder ? PERIPHERAL_CATALOG[folder]?.dimensions : undefined;
  if (!folder || !isRecord(dims)) return null;
  const name = option.mount?.variant ?? option.pinHolesVariant;
  const variants = dims.variants;
  const variant = name && isRecord(variants) && isRecord(variants[name]) ? variants[name] : null;
  return { dims, file: `${folder}/dimensions.json`, variant };
}

/** The clearance `holder.box.clearanceMm` declares, its five figures whole; the figure `file` lacks, named, where
 * `holder` declares none or not all. */
function clearanceOf(holder: unknown, file: string): { clearance: LykillBoxClearance } | { missing: string } {
  const box = isRecord(holder) ? holder.box : undefined;
  const c = isRecord(box) ? box.clearanceMm : undefined;
  if (c === undefined) return { missing: `${file} gives no box.clearanceMm` };
  const keys = ['sides', 'face', 'back', 'below', 'over'] as const;
  if (!isRecord(c) || !keys.every((k) => finite(c[k]) && (c[k] as number) >= 0)) return { missing: `${file} gives no whole box.clearanceMm (sides, face, back, below, over, none below 0)` };
  return { clearance: { sides: c.sides as number, face: c.face as number, back: c.back as number, below: c.below as number, over: c.over as number } };
}

/** A figure of the part, its variant's where the variant gives it, else the part's own. */
const figureOf = (file: { dims: Record<string, unknown>; variant: Record<string, unknown> | null }, read: (holder: Record<string, unknown>) => unknown): unknown =>
  (file.variant ? read(file.variant) : undefined) ?? read(file.dims);

/** The holder of a folder's clearance: the variant where it declares its own, else the folder. */
const clearanceHolderOf = (file: { dims: Record<string, unknown>; variant: Record<string, unknown> | null }): unknown =>
  figureOf(file, (h) => (isRecord(h.box) && h.box.clearanceMm !== undefined ? h : undefined));

/**
 * The part's OUTLINE in its model frame: its plan (`box.planMm`, min and max across and along: x and y in an MCU's
 * board frame, x and z in a model in its mount's axes) from its board's underside up to its tallest component
 * (`pcb_thickness_mm` plus `componentHeightMm`). The figures the file lacks, named, where any is missing.
 */
function partOutlineInModel(option: WallPartOption): { outline: PartBoxMm; file: ReturnType<typeof partFileOf> & object } | { missing: string } {
  const file = partFileOf(option);
  if (!file) return { missing: `its dimensions.json is not in the catalog` };
  const plan = figureOf(file, (h) => (isRecord(h.box) ? h.box.planMm : undefined));
  const thickness = figureOf(file, (h) => h.pcb_thickness_mm);
  const components = figureOf(file, (h) => h.componentHeightMm);
  const lacks = [
    isRecord(plan) && pairOf(plan.min) && pairOf(plan.max) ? null : 'box.planMm',
    finite(thickness) ? null : 'pcb_thickness_mm',
    finite(components) ? null : 'componentHeightMm',
  ].filter((m) => m !== null);
  if (lacks.length) return { missing: `${file.file} gives no ${lacks.join(', ')}` };
  const { min, max } = plan as { min: [number, number]; max: [number, number] };
  const top = (thickness as number) + (components as number);
  const outline: PartBoxMm = option.modelFrame === 'mount'
    ? { min: [min[0], 0, min[1]], max: [max[0], top, max[1]] }
    : { min: [min[0], min[1], 0], max: [max[0], max[1], top] };
  return { outline, file };
}

/** `box` (a part's model frame) through `m`, as the box of its eight corners. */
function boxThrough(box: PartBoxMm, m: THREE.Matrix4): PartBoxMm {
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(m);
    lo.min(v); hi.max(v);
  }
  return { min: [lo.x, lo.y, lo.z], max: [hi.x, hi.y, hi.z] };
}

/** A box in the SEATED frame offset by its clearance: its sides along x, under and over along y, the face end at the
 * low z, the back at the high z. */
const seatedBoxOf = ({ outline: o, clearance: c }: DeclaredBox): PartBoxMm => ({
  min: [o.min[0] - c.sides, o.min[1] - c.below, o.min[2] - c.face],
  max: [o.max[0] + c.sides, o.max[1] + c.over, o.max[2] + c.back],
});

/** THE PART'S OWN OUTLINE in the seated frame (as its mount holds it), with its file; the figures the file lacks,
 * named, where any is missing. */
function ownOutlineOf(option: WallPartOption): { outline: PartBoxMm; file: ReturnType<typeof partFileOf> & object } | { missing: string } {
  const read = partOutlineInModel(option);
  return 'missing' in read ? read : { outline: boxThrough(read.outline, partModelInMount(option)), file: read.file };
}

/** THE PART'S OWN BOX, declared: its own outline (`ownOutlineOf`) and its clearance, the instance's own where `fit`
 * moves it. */
function partBoxOf(option: WallPartOption, fit?: LykillPartFit): BoxOrMissing {
  const read = ownOutlineOf(option);
  if ('missing' in read) return read;
  const c = clearanceOf(clearanceHolderOf(read.file), read.file.file);
  if ('missing' in c) return c;
  return { box: { outline: read.outline, clearance: fitClearanceOf(c.clearance, fit) } };
}

/** THE PART'S OWN BOX in its BOARD frame (an MCU's: x across, y along with the port at +y, z up from its board's
 * underside): what it cuts on a PCB. The port end takes the face clearance; the clearance is the instance's own where
 * `fit` moves it. */
export function boardFrameBoxOf(option: WallPartOption, fit?: LykillPartFit): BoxOrMissing {
  const read = partOutlineInModel(option);
  if ('missing' in read) return read;
  if (option.modelFrame === 'mount') return { missing: `${read.file.file}: its model is in its mount's axes, not a board frame` };
  const c = clearanceOf(clearanceHolderOf(read.file), read.file.file);
  if ('missing' in c) return c;
  return { box: { outline: read.outline, clearance: fitClearanceOf(c.clearance, fit) } };
}

/** A box in an MCU's BOARD frame offset by its clearance: its sides along x, its back at the low y, its port at the
 * high y, under and over along z. */
export const boardBoxOf = ({ outline: o, clearance: c }: DeclaredBox): PartBoxMm => ({
  min: [o.min[0] - c.sides, o.min[1] - c.back, o.min[2] - c.below],
  max: [o.max[0] + c.sides, o.max[1] + c.face, o.max[2] + c.over],
});

/**
 * A PCB PART's own box: a part soldered on a PCB's face with no board or mount of its own (a connector), its file
 * naming the PCB's face in its model (`pcbFaceMm`, along the model's up axis). In the PCB FRAME (x across, z up from
 * the PCB's face): its plan (`box.planMm`, x and y in a model with z up, `modelFrame` `board`; x and z in a model in the
 * mount's axes, y up, `modelFrame` `mount`) from the PCB's face up to its tallest component (`componentHeightMm` over
 * that face), and its declared clearance (the instance's own where `fit` moves it). A VARIANT (`variant`, the folder's
 * `variants` entry of that id: a KF128's pin count, an MTS-102 or 202) reads its own figures over the folder's. A model
 * in the mount's axes stands up its +y, or its -y where the folder says `upFromPcb` [0, -1, 0] (the MTS's). `toPcb`: the
 * model frame into the PCB frame. The figures the file lacks, named, where any is missing.
 */
export function pcbPartBoxOf(folder: string, variant: string | undefined, fit?: LykillPartFit): { box: DeclaredBox; toPcb: THREE.Matrix4 } | { missing: string } {
  const dims = PERIPHERAL_CATALOG[folder]?.dimensions;
  const file = `${folder}/dimensions.json`;
  if (!isRecord(dims)) return { missing: `${file} is not in the catalog` };
  const own = variant !== undefined && isRecord(dims.variants) && isRecord(dims.variants[variant]) ? dims.variants[variant] : null;
  if (variant !== undefined && !own) return { missing: `${file} gives no variants.${variant}` };
  const read = (key: string): unknown => (own && own[key] !== undefined ? own[key] : dims[key]);
  const holder = own && own.box !== undefined ? own : dims;
  const plan = isRecord(holder.box) ? holder.box.planMm : undefined;
  const frame = read('modelFrame');
  const up = read('upFromPcb');
  const down = Array.isArray(up) && up.length === 3 && up[0] === 0 && up[1] === -1 && up[2] === 0;
  const upright = up === undefined || down || (Array.isArray(up) && up.length === 3 && up[0] === 0 && up[1] === 1 && up[2] === 0);
  const lacks = [
    isRecord(plan) && pairOf(plan.min) && pairOf(plan.max) ? null : 'box.planMm',
    finite(read('pcbFaceMm')) ? null : 'pcbFaceMm',
    finite(read('componentHeightMm')) ? null : 'componentHeightMm',
    frame === 'board' || frame === 'mount' ? null : 'modelFrame (board or mount)',
    upright && (frame === 'mount' || up === undefined) ? null : 'upFromPcb (+y or -y, in a model in the mount\'s axes)',
  ].filter((m) => m !== null);
  if (lacks.length) return { missing: `${file} gives no ${lacks.join(', ')}` };
  const c = clearanceOf(own && isRecord(own.box) && own.box.clearanceMm !== undefined ? own : dims, file);
  if ('missing' in c) return c;
  const { min, max } = plan as { min: [number, number]; max: [number, number] };
  const face = read('pcbFaceMm') as number;
  // A model in the mount's axes: its y up to z and its z along to the PCB frame's -y; up its -y, its -y up to z and its
  // z along to +y (both proper turns).
  const toPcb = frame === 'board'
    ? new THREE.Matrix4().makeTranslation(0, 0, -face)
    : down
      ? new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, face, 0, 0, 0, 1)
      : new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, -face, 0, 0, 0, 1);
  const along: [number, number] = frame === 'board' || down ? [min[1], max[1]] : [-max[1], -min[1]];
  const outline: PartBoxMm = { min: [min[0], along[0], 0], max: [max[0], along[1], read('componentHeightMm') as number] };
  return { box: { outline, clearance: fitClearanceOf(c.clearance, fit) }, toPcb };
}

/** A PART ON A MOUNT's box: the body its folder declares behind the end face (`bodyBoxMm`, the seated frame), its
 * clearance the part's (`box.clearanceMm`, the variant's where it gives one; the instance's own where `fit` moves it). */
function mountedBoxOf(option: WallPartOption, fit?: LykillPartFit): BoxOrMissing {
  const spec = option.mount!;
  const file = partFileOf(option);
  if (!file) return { missing: `${spec.dimensionsPath} is not in the catalog` };
  const c = clearanceOf(clearanceHolderOf(file), file.file);
  if ('missing' in c) return c;
  return { box: { outline: turnedBoxOf(spec.bodyBoxMm, spec), clearance: fitClearanceOf(c.clearance, fit) } };
}

/** THE PCB PART `option`'s box (`pcbPartBoxOf`): its folder's, its variant's own where the option is one of a folder's
 * variants (its id the variant's key). */
export function pcbOptionBoxOf(option: WallPartOption, fit?: LykillPartFit): ReturnType<typeof pcbPartBoxOf> {
  if (!option.partFolder) return { missing: `${option.label} names no part folder` };
  return pcbPartBoxOf(option.partFolder, option.group ? option.value : undefined, fit);
}

/** The clearance `option`'s box declares (a PCB part on a PCB board, `pcbPart`, its PCB box; else a part on a mount's,
 * else the part's own), before any instance's numbers over it; the figure its file lacks, named, where the box cannot
 * be made. */
export function declaredClearanceOf(option: WallPartOption, pcbPart = false): { clearance: LykillBoxClearance } | { missing: string } {
  const own = pcbPart ? pcbOptionBoxOf(option) : option.mount ? mountedBoxOf(option) : partBoxOf(option);
  return 'missing' in own ? own : { clearance: own.box.clearance };
}

/**
 * THE PARENT'S BOX (see the header), in the seated frame: a part on a mount, its declared body offset by its clearance,
 * less everything past the mount's end face (its low z); a part with no mount, its own box. The figure a file lacks,
 * named, where the box cannot be made. The clearance is the instance's own where `fit` moves it.
 */
export function parentBoxOf(option: WallPartOption, fit?: LykillPartFit): { box: PartBoxMm } | { missing: string } {
  if (!option.mount) {
    const part = partBoxOf(option, fit);
    return 'missing' in part ? part : { box: seatedBoxOf(part.box) };
  }
  const own = mountedBoxOf(option, fit);
  if ('missing' in own) return own;
  const box = seatedBoxOf(own.box);
  const faceZ = turnedBoxOf(option.mount.boxMm, option.mount).min[2];
  return { box: { min: [box.min[0], box.min[1], Math.max(box.min[2], faceZ)], max: box.max } };
}

/** THE BARE BODY of a part on a mount (see the header), in the seated frame: its mount's box and the body its folder
 * declares behind the end face (`bodyBoxMm`) as one box, no clearance; `null` with no mount. */
export function bareBodyOf(option: WallPartOption): PartBoxMm | null {
  const spec = option.mount;
  if (!spec) return null;
  const mount = turnedBoxOf(spec.boxMm, spec);
  const body = turnedBoxOf(spec.bodyBoxMm, spec);
  return {
    min: [0, 1, 2].map((i) => Math.min(mount.min[i], body.min[i])) as [number, number, number],
    max: [0, 1, 2].map((i) => Math.max(mount.max[i], body.max[i])) as [number, number, number],
  };
}

/**
 * THE SEAT BOX of `option` (see the header), in the seated frame, with THE SEAT POINT in it (`mountToWall.seat.ts`). A
 * part on a mount: its mount's box (turned where `faceEnd` says), the point on the end face (the seated low z) at the
 * middle of its width, at its first opening's height (else the end face's middle height). A part with no mount: its own
 * outline (`ownOutlineOf`), the point at its middle; the figures its file lacks, named, where the outline cannot be
 * made.
 */
export function seatBoxOf(option: WallPartOption & { mount: WallPartMountSpec }): SeatBoxMm;
export function seatBoxOf(option: WallPartOption): SeatBoxMm | { missing: string };
export function seatBoxOf(option: WallPartOption): SeatBoxMm | { missing: string } {
  const spec = option.mount;
  const middle = (box: PartBoxMm, i: number): number => (box.min[i] + box.max[i]) / 2;
  if (!spec) {
    const own = ownOutlineOf(option);
    if ('missing' in own) return own;
    const box = own.outline;
    return { min: box.min, max: box.max, pointMm: [middle(box, 0), middle(box, 1), middle(box, 2)] };
  }
  const box = turnedBoxOf(spec.boxMm, spec);
  return { ...box, pointMm: [middle(box, 0), spec.openings[0]?.centreMm[1] ?? middle(box, 1), box.min[2]] };
}

/** Each sphere's segments round its circle: a 2 mm arc sags under 0.1 mm. */
const BOX_ARC_SEGMENTS = 16;

/** The least semi-axis of a box corner, mm: a corner with no clearance on a face is this flat there. */
const BOX_MIN_SEMI_MM = 1e-3;

/**
 * THE BOX AS A SOLID (see the header): the hull of one ellipsoid at each corner of `outline`, its semi-axes the
 * clearances of the faces that meet there (`lo` on the low side of each axis, `hi` on the high), placed by `place`.
 * `raiseHighZMm` lifts the corners on the high-z side by that much first (a cut through all on that face). The box's
 * low side is the outline's bottom less the low-z clearance (Below): the body's underside, never what stands under it.
 * The caller owns the solid.
 */
export function boxSolid(
  mf: ManifoldToplevel, outline: PartBoxMm, lo: [number, number, number], hi: [number, number, number], place: THREE.Matrix4, raiseHighZMm = 0,
): Manifold {
  const corners: Manifold[] = [];
  try {
    for (const sx of [0, 1]) for (const sy of [0, 1]) for (const sz of [0, 1]) {
      const semi = [sx ? hi[0] : lo[0], sy ? hi[1] : lo[1], sz ? hi[2] : lo[2]].map((s) => Math.max(s, BOX_MIN_SEMI_MM)) as [number, number, number];
      const at = new THREE.Vector3(
        sx ? outline.max[0] : outline.min[0], sy ? outline.max[1] : outline.min[1], sz ? outline.max[2] + raiseHighZMm : outline.min[2],
      );
      const ball = mf.Manifold.sphere(1, BOX_ARC_SEGMENTS);
      corners.push(ball);
      const shaped = ball.scale(semi);
      corners.push(shaped);
      const m = new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).premultiply(place);
      corners.push(shaped.transform(Array.from(m.elements) as unknown as Mat4));
    }
    return mf.Manifold.hull(corners.filter((_, i) => i % 3 === 2));
  } finally {
    corners.forEach((c) => c.delete());
  }
}

/**
 * THE RUN AS A SOLID: the box's section across `axis` (0: x, 1: y), carried along `axis` from `outline.min` to
 * `outline.max` on it. The section is the box's own: across, the clearances of the two faces beside it (`lo`, `hi`);
 * up, from the outline's bottom less its low clearance (Below) to the outline's top lifted by `raiseHighZMm` and its
 * high clearance: every face on the instance's clearance as the box is. Its four corners are arcs of `cornerMm` (0: square), the port cutter's own section (`roundedRectOf`). Placed by
 * `place`. The caller owns the solid.
 */
export function runSolid(
  mf: ManifoldToplevel, outline: PartBoxMm, axis: 0 | 1, lo: [number, number, number], hi: [number, number, number], place: THREE.Matrix4,
  raiseHighZMm: number, cornerMm: number,
): Manifold {
  const j = 1 - axis;
  const semi = (s: number): number => Math.max(s, BOX_MIN_SEMI_MM);
  const across: [number, number] = [outline.min[j] - semi(lo[j]), outline.max[j] + semi(hi[j])];
  const bottom = outline.min[2] - semi(lo[2]);
  const top = outline.max[2] + raiseHighZMm + semi(hi[2]);
  const handles: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T): T => { handles.push(x); return x; };
  try {
    const prism = keep(roundedRectOf(mf, across[1] - across[0], top - bottom, cornerMm, keep).extrude(outline.max[axis] - outline.min[axis]));
    // The section is drawn about its centre with the extrusion along z; stood on the outline's axes by a proper turn.
    const turn = axis === 0
      ? new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))
      : new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
    const at = new THREE.Vector3();
    at.setComponent(j, (across[0] + across[1]) / 2);
    at.setComponent(2, (bottom + top) / 2);
    at.setComponent(axis, outline.min[axis]);
    const m = new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(turn).premultiply(place);
    return prism.transform(Array.from(m.elements) as unknown as Mat4);
  } finally {
    disposeAll(...handles);
  }
}

/** A body placed: its plan footprint (four corners, the half's own frame or its reflection) and its height range. */
export interface PlacedBody {
  polygon: { x: number; y: number }[];
  zMin: number;
  zMax: number;
}

/** `box` (mount frame) on `seat` over `datumZ`, as the screw bosses read it; `mirrored` reflects it in x (a build frame
 * that is the half's own reflected). */
export function placedBodyOf(box: PartBoxMm, seatBox: SeatBoxMm, seat: LykillPartPlanSeat, datumZ: number, mirrored: boolean): PlacedBody {
  const pose = mountPoseOf(seat, seatBox, datumZ);
  const corners: THREE.Vector3[] = [];
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) {
    corners.push(new THREE.Vector3(x, y, z).applyMatrix4(pose));
  }
  const zs = corners.map((c) => c.z);
  // The pose may be tilted: the plan footprint is the hull of the box's eight corners.
  const plan = convexHull2D(corners.map((v) => ({ x: mirrored ? -v.x : v.x, y: v.y })));
  return { polygon: plan, zMin: Math.min(...zs), zMax: Math.max(...zs) };
}

/** THE BAND'S SECTION, where the part is set in its wall: the band's width and height from the end face to the band's
 * back, on `seat` over `datumZ`, as the screw bosses read it (a span no screw takes); `mirrored` as in `placedBodyOf`.
 * None with no mount or the instance's cut off (nothing is set in). */
export function sectionBodyOf(input: Pick<MountToWallInput, 'box' | 'band' | 'setIn'>, seat: LykillPartPlanSeat, datumZ: number, mirrored: boolean): PlacedBody | null {
  const { band } = input;
  if (!input.setIn || !band) return null;
  const [cx, cy] = band.centre;
  const section: PartBoxMm = { min: [cx - band.widthMm / 2, cy - band.heightMm / 2, band.faceZ], max: [cx + band.widthMm / 2, cy + band.heightMm / 2, band.backZ] };
  return placedBodyOf(section, input.box, seat, datumZ, mirrored);
}

/** THE BASEPLATE IN A BOX is a collision line (the baseplate is never cut): the line naming the part whose placed
 * box `body` reaches under the baseplate's top `baseplateTopZ`, or `null`. The depth is read to 0.1 mm and then
 * compared with the build tolerance: a depth the printer cannot show (0.4 mm or less as read) is no difference. */
export function baseplateInBoxLine(name: string, body: PlacedBody, baseplateTopZ: number): string | null {
  const underTenths = Math.round((baseplateTopZ - body.zMin) * 10);
  if (underTenths <= Math.round(BUILD_TOLERANCE_MM * 10)) return null;
  return `the baseplate stands in the ${name}: its box reaches ${(underTenths / 10).toFixed(1)} mm under the baseplate's top`;
}

/** A part's report with the seat it stands on. */
type SeatedReport = MountToWallReport & { seat: LykillPartPlanSeat };

/**
 * A part's box `box` (its seated frame) as a keep-out body named `name` (a key's keep-out box that would strike it is a
 * collision named in the bar): one oriented box, its seated frame carried by `pose` into the frame the check reads.
 */
export function partKeepOutBody(name: string, pose: THREE.Matrix4, box: PartBoxMm): KeyBodyObb {
  const centre = new THREE.Vector3(
    (box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2,
  ).applyMatrix4(pose);
  const turn = new THREE.Matrix3().setFromMatrix4(pose);
  const axis = (v: THREE.Vector3): [number, number, number] => { const a = v.applyMatrix3(turn).normalize(); return [a.x, a.y, a.z]; };
  return {
    name,
    centre: [centre.x, centre.y, centre.z],
    axes: [axis(new THREE.Vector3(1, 0, 0)), axis(new THREE.Vector3(0, 1, 0)), axis(new THREE.Vector3(0, 0, 1))],
    halfExtents: [(box.max[0] - box.min[0]) / 2, (box.max[1] - box.min[1]) / 2, (box.max[2] - box.min[2]) / 2],
  };
}

/** A part's parent box as a keep-out body (`partKeepOutBody`) on the seat `report` carries, in the half's own frame. */
const keepOutBodyOf = (report: SeatedReport, seatBox: SeatBoxMm, box: PartBoxMm): KeyBodyObb =>
  partKeepOutBody(report.partName, mountPoseOf(report.seat, seatBox, report.datumZ), box);

/** The keep-out bodies of a half's placed parts (`reports`: the geometry store's, by the instance's id): each part's
 * parent box on its seat. A part whose box or seat box cannot be made has none (the bar names why). */
export function partBodiesOf(reports: WallPartReports, parts: readonly PartInstance[], hand: MountHand, engine: LykillPartEngine): KeyBodyObb[] {
  return parts.flatMap((part) => {
    const report = reports[part.id];
    const option = partOptionOf(part);
    if (!report?.seat || !option) return [];
    const parent = parentBoxOf(option, fitOfEngine(part.fit, hand, engine));
    const seatBox = seatBoxOf(option);
    return 'box' in parent && !('missing' in seatBox) ? [keepOutBodyOf({ ...report, seat: report.seat }, seatBox, parent.box)] : [];
  });
}

type P2 = { x: number; y: number };

/** The convex hull of plan points (counter-clockwise). */
export function convexHull2D(points: readonly P2[]): P2[] {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length < 3) return pts;
  const cross = (o: P2, a: P2, b: P2): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: P2[] = [], upper: P2[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Whether two convex plan polygons overlap (separating axes on both polygons' edge normals: apart only where some
 * axis parts them). */
export function convexOverlap(a: readonly P2[], b: readonly P2[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 1e-9) continue;
      const nx = -(q.y - p.y) / len, ny = (q.x - p.x) / len;
      const span = (pts: readonly P2[]): [number, number] => {
        let lo = Infinity, hi = -Infinity;
        for (const v of pts) { const d = v.x * nx + v.y * ny; lo = Math.min(lo, d); hi = Math.max(hi, d); }
        return [lo, hi];
      };
      const [alo, ahi] = span(a), [blo, bhi] = span(b);
      if (blo >= ahi || alo >= bhi) return false;
    }
  }
  return true;
}

/** One tier of a key's keep-out in plan (convex) and its lowest corner's z, in the build frame; a key gives one per
 * tier, under the one `id`. */
export interface KeyKeepOutPlan {
  id: string;
  polygon: P2[];
  bottomZ: number;
}

/**
 * A PART'S ROOM, local: how far the case's floor must go down so the box's top (`topZ`) stands under every key
 * keep-out tier over its plan footprint (`footprint`) and under the plate's underside there (`plateUndersideZ`, the
 * lowest plate point over the footprint; `null`: not read), mm (0: room enough), with the keys that set it.
 */
export function partRoomRaiseMm(
  topZ: number, footprint: readonly P2[], keys: readonly KeyKeepOutPlan[], plateUndersideZ: number | null,
): { raiseMm: number; ceilingZ: number | null; keyIds: string[] } {
  const over = keys.filter((k) => convexOverlap(footprint, k.polygon));
  const lows = [...over.map((k) => k.bottomZ), ...(plateUndersideZ !== null ? [plateUndersideZ] : [])];
  if (!lows.length) return { raiseMm: 0, ceilingZ: null, keyIds: [] };
  const ceilingZ = Math.min(...lows);
  return { raiseMm: Math.max(0, Math.ceil((topZ - ceilingZ) * 100 - 1e-6) / 100), ceilingZ, keyIds: [...new Set(over.map((k) => k.id))] };
}

/** The box a part's ROOM is read over (see the header), in the seated frame: its parent box `keepOut`, over its span
 * where the part stands on both halves (`spanBoxOf`). */
export const roomBoxOf = (input: Pick<MountToWallInput, 'box' | 'spanned'>, keepOut: PartBoxMm): PartBoxMm =>
  (input.spanned ? spanBoxOf(keepOut, input.box.pointMm[0]) : keepOut);

/** The top of a part's parent box on a placed seat (build frame z): its highest corner as posed (the seat's height and
 * the box's top with the mount flat; higher when it is tilted). */
export const keepOutTopZ = (input: Pick<MountToWallInput, 'box'> & { keepOut: PartBoxMm }, report: { datumZ: number; seat: LykillPartPlanSeat }): number =>
  placedBodyOf(input.keepOut, input.box, report.seat, report.datumZ, false).zMax;

/** A part's parent box in plan on its seat, the build frame. */
export function keepOutFootprint(input: Pick<MountToWallInput, 'box'> & { keepOut: PartBoxMm }, report: { datumZ: number; seat: LykillPartPlanSeat }, mirrored: boolean): P2[] {
  return placedBodyOf(input.keepOut, input.box, report.seat, report.datumZ, mirrored).polygon;
}
