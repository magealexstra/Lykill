/**
 * mountToWall.pcbCut.ts -- A PART RIGID ON A PCB'S TOP FACE CUTS THE CASE BY ITS BOX AND ITS PORTS. A PCB board's parts
 * have no mount, seat or joins: each MCU of the list stands on the PCB at its bay (`mcuBayPoseOf`), posed as it is
 * drawn (`pcbMcuSeatOf`); a PCB part of the list stands at its seat (`mountToWall.pcbSeat.ts`: its footprint's
 * record, else the file's record with the project's move over it), as it is drawn. Each part's box (its outline offset by its declared clearance,
 * the corners arcs of it: `boardFrameBoxOf` for the MCU, `pcbPartBoxOf` for a PCB part, `mountToWall.box.ts`) cuts:
 *
 * - THE FACEPLATE, by the box as it stands (THE POCKET), so the plate covers the part and its inside edges are rounded
 *   as the box is. THE SWAP: where the pocket cannot leave the thin-wall floor (two line widths, 0.8 mm) of faceplate
 *   over the box's top, the box cuts THROUGH ALL on its top face on its own. CUT THROUGH: the instance's `cutThrough`
 *   for the half (each half of a part on both reads its own flag) forces through all where the pocket would hold. Through all is the top face only: the box's corners on its top side
 *   are lifted past the plate's top, so the window is the box's own plan and sideways the box cuts its clearance.
 *   THE EDGE: where a cut would leave the plate's edge thinner than the thin-wall floor, the cut runs out through the
 *   edge there as an open notch, so no sliver is left (`edgeNotchOf`), for every part's cut alike.
 * - THE WALLS it reaches, by the same box as it stands: sideways by its clearance (`wallsWithPcbCuts`).
 * - Each PORT's cutter (`mountToWall.cutter.ts`: one profile a connection type, on the connector's face, through all)
 *   runs through the walls and the faceplate, the sliver rule read on each (the faceplate's own faces for its cut).
 * - THE RUN: a part that declares no port but whose mouth was measured (`portFacts.axis`, the TRRS jack's) has its box
 *   run out along that axis (`pcbRunSolid`): the box's own section (its width, its height, every face on the instance's
 *   clearance as the box's, Below among them: the cut reaches Below under the part's body, past the PCB's face where it
 *   is larger) carried from the part's face on the mouth
 *   side to `RUN_PAST_CASE_MM` past the case's outer face, so the cut passes clean through the wall, a corner too. The
 *   section's four corners are rounded by the radius the part declares for its run (`portFacts.cornerMm`), the port
 *   cutter's own section (`roundedRectOf`, in `runSolid`). It is cut wherever the box is cut, walls and faceplate, and
 *   its plan is kept off by the screws beside the box's (`pcbCutKeepOuts`).
 *
 * The box's faces take their clearance by the way the part faces: the side its first port faces (else its measured
 * mouth, `portFacts.axis`) takes `face`, the far side `back`, the two across `sides`; under the part `below`, over it `over`: clearances round the part as it stands (the
 * MCU on its own lift, `mcuBayPoseOf`), never its place. THE BOX'S BOTTOM IS THE PART'S BODY'S UNDERSIDE LESS BELOW (the outline's z 0, never the pins or
 * pegs), so a larger Below cuts the walls deeper, under the PCB's face. A PART ON THE PCB'S UNDERSIDE (the MCU
 * or any PCB part, one rule) CUTS ITS PORTS ALONE (`portOnly`): each port's cutter through the walls at its pose there, never its
 * box; the case keeps its room below the PCB instead (`underReachMm`, `flatEdits.partsUnderPcb.ts`). The baseplate ignores the cut.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { CrossSection, Manifold, ManifoldToplevel, Mat4, Vec2 } from 'manifold-3d';
import { pcbThicknessMmFor, type LykillBoard, type LykillPartFitsByEngine, type LykillPartFlags } from '@/types/lykillBoard';
import type { SwitchType } from '@/types/keyboardTypes';
import { bayHintLine, mcuBayPoseOf, partOnBody } from './mountToWall.mcuBayFit';
import { bufferGeometryToManifold, manifoldMeshToBufferGeometry } from '../manifold';
import { resolveRenderedPcbDatum } from '../enclosure/baseplateZDatums';
import { disposeAll, normalizeCcw } from '../shell/outline2d';
import { DEFAULT_LINE_WIDTH_MM } from '../shell/shellChecks';
import { keyKeepOutBox } from '../shell/shellKeepOut';
import type { SocketCriticalPoints3D } from '../shell/socketSolid';
import { boardFrameBoxOf, boxSolid, convexHull2D, convexOverlap, runSolid } from './mountToWall.box';
import { fitOfEngine } from './mountToWall.fit';
import { partFlagOf } from './mountToWall.partFlags';
import { cuttersOf, type CutterCase } from './mountToWall.cutter';
import { dropIslands } from './mountToWall.islands';
import { openingThrough, pcbPartSeatsOf, pcbStanceLiftMm, pcbStanceTurnOf, portsOf, type PcbPartStance } from './mountToWall.pcbSeat';
import type { MountOpening, PcbBoxCut } from './mountToWall.types';
import type { BoardPartSeats, PartInstance, PartPlacement } from '@/types/keyboardTypes.partSeat';
import type { PartBoxMm } from '@/data/peripheralCatalog.part';
import { PCB_SEAT_ENGINE, type ProjectPartSeats } from './mountToWall.seat';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import type { LykillSide } from '@/types/lykillBoard.side';
/** The least faceplate a cut leaves, over a pocket's top and between a cut and the plate's edge: the thin-wall floor
 * the checks use, mm. */
const THIN_WALL_MM = 2 * DEFAULT_LINE_WIDTH_MM;
/** A cut through all runs this far past the plate's top, mm. */
const THROUGH_PAST_TOP_MM = 2;
/** A box cuts the walls where it takes more than this of them, mm3. */
const MEETS_MIN_MM3 = 0.001;

/** A line of a half's PCB cuts for the collisions bar, and the part instance it is about (`partId`; absent on a line
 * that names no one part, the bay's hint). */
export interface PcbCutFailure {
  message: string;
  partId?: string;
}

/** A half's PCB parts: each one's cut, and a line for each part whose box or ports cannot be made (the collisions
 * bar's), each with its part. */
export interface PcbCuts {
  cuts: PcbBoxCut[];
  failures: PcbCutFailure[];
}

/** `message` as the line of the part instance `partId` (none: a line of no one part). */
const failureOf = (message: string, partId: string | undefined): PcbCutFailure => ({ message, ...(partId ? { partId } : {}) });

const NO_PCB_CUTS: PcbCuts = Object.freeze({ cuts: [], failures: [] }) as PcbCuts;

/** An MCU on the half: its type, its placement, the bay it names, its Cut Through flag (per half) and its own numbers
 * over the declared ones. */
type PcbCutPart = { id?: string; type: string; cutThrough?: true | LykillPartFlags; fit?: LykillPartFitsByEngine; footprint?: string } & Partial<PartPlacement>;

/** What the cuts read of the project: the board's parts and the project's seats of them (the store's
 * `partSeatsByBoard`). */
export interface PcbCutParts {
  parts: readonly PartInstance[];
  partSeatsByBoard: Readonly<Record<string, BoardPartSeats>>;
}

type V3 = [number, number, number];

/** The clearance on the low and high side of each axis: `face` on the side the part faces (`facing`: its first port's
 * axis, else its measured mouth's), `back` across from it, `sides` on the other horizontal axis; facing nowhere, the
 * face side is +y. */
function sidesByFacing(c: { sides: number; face: number; back: number; below: number; over: number }, facing: V3 | null): { lo: V3; hi: V3 } {
  const a = facing ?? [0, 1, 0];
  const k = Math.abs(a[0]) > Math.abs(a[1]) ? 0 : 1;
  const lo: V3 = [c.sides, c.sides, c.below];
  const hi: V3 = [c.sides, c.sides, c.over];
  if (a[k] >= 0) { hi[k] = c.face; lo[k] = c.back; } else { lo[k] = c.face; hi[k] = c.back; }
  return { lo, hi };
}

/** The cut of a box standing at (x, y, z) on the PCB's face at `floorZ`, under a plate whose top is at `plateTopZMm`:
 * through all where Cut Through is set or the pocket cannot hold, with its line (`pose`, how the part stands, first). */
function cutOf(
  name: string, partId: string | undefined, outline: PartBoxMm, lo: V3, hi: V3, at: { x: number; y: number; z: number; rotationRad: number; floorZ: number },
  plateTopZMm: number, cutThrough: boolean, openings: MountOpening[], pose?: string,
): PcbBoxCut {
  const topZ = at.z + outline.max[2] + hi[2];
  const roofMm = plateTopZMm - topZ;
  const pocketHolds = roofMm >= THIN_WALL_MM;
  const size = `${(outline.max[0] - outline.min[0] + lo[0] + hi[0]).toFixed(2)} x ${(outline.max[1] - outline.min[1] + lo[1] + hi[1]).toFixed(2)} mm`;
  const how = cutThrough
    ? `the box ${size} cut through all on its top face: Cut Through is set (the pocket would leave ${roofMm.toFixed(2)} mm over its top)`
    : pocketHolds
      ? `the box ${size} pocketed into the faceplate: ${roofMm.toFixed(2)} mm of faceplate over its top`
      : `the box ${size} swapped to through all on its top face: the pocket would leave ${roofMm.toFixed(2)} mm over its top, under the ${THIN_WALL_MM.toFixed(2)} mm floor`;
  const line = pose ? `${pose}; ${how}` : how;
  return { name, ...(partId ? { partId } : {}), outline, lo, hi, ...at, topZ, throughAll: cutThrough || !pocketHolds, portOnly: false, line, openings };
}

/** `cut`, a part's on the PCB's underside: its ports alone (`portOnly`, see the header), with its line. */
function portOnlyCut(cut: PcbBoxCut, stands: string): PcbBoxCut {
  const ports = cut.openings.length ? `${cut.openings.map((o) => o.name).join(', ')} port${cut.openings.length > 1 ? 's are' : ' is'}` : 'ports are';
  return { ...cut, portOnly: true, throughAll: false, line: `${cut.name} at (${cut.x.toFixed(3)}, ${cut.y.toFixed(3)}), on its underside${stands}, its box ${underReachMm(cut).toFixed(2)} mm under the PCB with its ports' holes; only its ${ports} cut, never its box` };
}

/** Past the thin-wall floor under a port's hole, so the web the floor leaves is never read as the floor itself (the
 * sliver rule reads a face at the floor's distance as a sliver), mm: a hundredth, below any print's reach. */
const WEB_READ_MARGIN_MM = 0.01;

/**
 * How far under the PCB's underside (`cut.floorZ`) the part of a cut on the underside reaches, mm: its box's lowest
 * point (its outline offset by its clearance, as it stands), or its ports' holes' with the thin-wall floor under them
 * (the sliver rule swallows less, `mountToWall.cutter.ts`) where they reach further: the room the case keeps below the
 * PCB for it (`flatEdits.partsUnderPcb.ts`), since a port's cutter is never let through the baseplate.
 */
export function underReachMm(cut: PcbBoxCut): number {
  let low = cut.z + cut.outline.min[2] - cut.lo[2];
  for (const o of cut.openings) {
    const a = new THREE.Vector3(...o.axis).normalize();
    const u = new THREE.Vector3(...o.widthAxis).normalize();
    const v = new THREE.Vector3().crossVectors(a, u);
    const { shape, sizeMm, clearanceMm: c } = o.profile;
    const half: [number, number] = shape === 'round' ? [sizeMm[0] / 2 + c, sizeMm[0] / 2 + c] : [sizeMm[0] / 2 + c, sizeMm[1] / 2 + c];
    low = Math.min(low, cut.z + o.faceCentreMm[2] - Math.abs(u.z) * half[0] - Math.abs(v.z) * half[1] - THIN_WALL_MM - WEB_READ_MARGIN_MM);
  }
  return cut.floorZ - low;
}

/** The MCU's cut where it stands on `body`'s half (`mcuBayPoseOf`), `null` where it stands nowhere or does not fit its bay; or the bar's
 * line, with the MCU's instance, where its box or its ports cannot be made. On the PCB's underside, its ports alone
 * (`portOnlyCut`), as every PCB part's there. */
function mcuCutOf(
  board: LykillBoard, body: LykillSide, part: PcbCutPart, project: ProjectPartSeats,
  switchType: SwitchType, plateTopZMm: number,
): PcbBoxCut | PcbCutFailure | null {
  const pose = mcuBayPoseOf(board, body, part.type, {
    id: part.id, halves: part.halves ?? null, mount: part.mount ?? null, components: part.components ?? null, fit: part.fit, footprint: part.footprint,
  }, project);
  if (!pose) return null;
  const name = `MCU ${pose.option.label} on the PCB`;
  const declared = boardFrameBoxOf(pose.option, fitOfEngine(part.fit, body, PCB_SEAT_ENGINE));
  if ('missing' in declared) return failureOf(`${name}: its box cannot be made: ${declared.missing}`, part.id);
  const ports = portsOf(pose.option.partFolder, pose.option.pinHolesVariant);
  if ('failure' in ports) return failureOf(`${name}: its ports cannot be read: ${ports.failure}`, part.id);
  const { outline: o, clearance: c } = declared.box;
  // Turned over about its own y: x and z negated, so each axis's low and high sides swap.
  const t = pose.turned;
  const turn = new THREE.Matrix4().makeScale(t ? -1 : 1, 1, t ? -1 : 1);
  const outline: PartBoxMm = t ? { min: [-o.max[0], o.min[1], -o.max[2]], max: [-o.min[0], o.max[1], -o.min[2]] } : o;
  const openings = ports.openings.map((p) => openingThrough(p, turn));
  const lo: V3 = [c.sides, c.back, t ? c.over : c.below];
  const hi: V3 = [c.sides, c.face, t ? c.below : c.over];
  const datum = resolveRenderedPcbDatum(switchType, pcbThicknessMmFor(board, body));
  const floorZ = pose.back ? datum.undersideZ : datum.topZ;
  const at = { x: pose.x, y: pose.y, z: pose.back ? floorZ - pose.liftMm : floorZ + pose.liftMm, rotationRad: pose.rotationRad, floorZ };
  const cut = cutOf(name, part.id, outline, lo, hi, at, plateTopZMm, partFlagOf(part.cutThrough, body), openings, pose.liftLine);
  return pose.back ? portOnlyCut(cut, ` (${pose.liftLine})`) : cut;
}

/** `outline` and its clearances (`lo`, `hi`) as a part set on its seat holds them (`pcbStanceTurnOf`: turned over, and
 * the right half's twin): each axis kept or negated, with its shift; a negated axis's low and high sides swap. */
function turnedOutlineOf(outline: PartBoxMm, lo: V3, hi: V3, stance: PcbPartStance): { outline: PartBoxMm; lo: V3; hi: V3 } {
  const e = pcbStanceTurnOf(stance).elements;
  const min = [...outline.min] as V3, max = [...outline.max] as V3, l = [...lo] as V3, h = [...hi] as V3;
  for (const k of [0, 1, 2]) {
    const shift = e[12 + k];
    if (e[5 * k] < 0) {
      [min[k], max[k]] = [shift - outline.max[k], shift - outline.min[k]];
      [l[k], h[k]] = [hi[k], lo[k]];
    } else {
      [min[k], max[k]] = [outline.min[k] + shift, outline.max[k] + shift];
    }
  }
  return { outline: { min, max }, lo: l, hi: h };
}

/** The cuts of the PCB parts on `side`'s half (`pcbPartSeatsOf`), each at its seat as it stands: one on the PCB's top
 * face by its box and ports, Cut Through its instance's own; one on the underside by its ports alone (`portOnly`); a
 * line for each whose box or ports cannot be made, and its seat's lines that do not stop it (`PcbPartSeat.misses`). */
function pcbPartCutsOf(board: LykillBoard, side: 'left' | 'right', held: PcbCutParts, switchType: SwitchType, plateTopZMm: number): PcbCuts {
  const cuts: PcbBoxCut[] = [];
  const failures: PcbCutFailure[] = [];
  for (const { part, name, seat, stance, made, misses } of pcbPartSeatsOf(board, side, held.parts, engineSeatsOf(held.partSeatsByBoard, board.id, PCB_SEAT_ENGINE), switchType)) {
    failures.push(...misses.map((miss) => failureOf(miss, part.id)));
    if ('failure' in made) { failures.push(failureOf(made.failure, part.id)); continue; }
    const { box, openings } = made;
    const sides = sidesByFacing(box.clearance, made.facing);
    const { outline, lo, hi } = turnedOutlineOf(box.outline, sides.lo, sides.hi, stance);
    const turn = pcbStanceTurnOf(stance);
    const at = { x: seat.x, y: seat.y, z: stance.faceZ + pcbStanceLiftMm(stance), rotationRad: THREE.MathUtils.degToRad(seat.yawDeg), floorZ: stance.faceZ };
    const facing = made.facing ? new THREE.Vector3(...made.facing).transformDirection(turn).toArray() as V3 : null;
    const mouth = openings.length === 0 ? facing : null;
    const run = mouth && made.runCornerMm !== null ? { mouth, cornerMm: made.runCornerMm } : null;
    const cut = { ...cutOf(name, part.id, outline, lo, hi, at, plateTopZMm, partFlagOf(part.cutThrough, side), openings.map((o) => openingThrough(o, turn))), facing, run };
    cuts.push(stance.back
      ? portOnlyCut(cut, `${stance.turned ? ', turned over' : ''}: its body from z ${stance.faceZ.toFixed(2)} (the PCB's underside) down to z ${(stance.faceZ - box.outline.max[2]).toFixed(2)}`)
      : cut);
  }
  return { cuts, failures };
}

/**
 * The cuts on `side`'s half of `board` (a PCB board, `pcbBoard`), the faceplate's top at `plateTopZMm`: each MCU's of
 * `held.parts` on the half, where it stands (`mcuBayPoseOf`), and each PCB part's at its seat; none off a PCB board. A part whose box or ports
 * cannot be made cuts nothing; its line is in `failures`, as is the bay's hint where the board's parts list no MCU
 * (`bayHintLine`).
 */
export function pcbCutsOf(
  board: LykillBoard | null | undefined, side: 'left' | 'right', held: PcbCutParts, pcbBoard: boolean, switchType: SwitchType, plateTopZMm: number,
): PcbCuts {
  if (!pcbBoard || !board) return NO_PCB_CUTS;
  const body: LykillSide = board.topology.bodies.includes(side) ? side : 'center';
  const listed = held.parts.filter((p) => p.kind === 'mcu');
  const hint = listed.length === 0 ? bayHintLine(board, body) : null;
  const mcus = listed.filter((p) => partOnBody(board, 'mcu', p, body)).map((p) => mcuCutOf(board, body, p, engineSeatsOf(held.partSeatsByBoard, board.id, PCB_SEAT_ENGINE), switchType, plateTopZMm));
  const parts = pcbPartCutsOf(board, side, held, switchType, plateTopZMm);
  return {
    cuts: [...mcus.filter((c): c is PcbBoxCut => c !== null && 'outline' in c), ...parts.cuts],
    failures: [...(hint ? [failureOf(hint, undefined)] : []), ...mcus.filter((c): c is PcbCutFailure => c !== null && 'message' in c), ...parts.failures],
  };
}

/** The cut's place: the outline's frame turned about the vertical and set at its origin. */
const placeOf = (cut: PcbBoxCut): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationZ(cut.rotationRad).setPosition(cut.x, cut.y, cut.z);

/** A piece of plate left by a cut smaller than this in plan is the offsets' rounding, not a sliver, mm2. */
const SLIVER_MIN_MM2 = 0.01;
/** Segments of a full circle on the edge read's round offsets. */
const EDGE_ARC_SEGMENTS = 32;

/**
 * THE EDGE: the plate `cut` would leave between its plan (`pcbBoxCutPlan`) and the plate's edge (`edge`, the plate's
 * outline in plan, the half's frame) thinner than `THIN_WALL_MM`, in plan: what of the plate beside the cut no disc of
 * that width fits in, with the cut's own corners beside it, so the cut runs out through the edge there as an open
 * notch. The keys' openings are not read: the web between a cut and an opening is not the edge. `null` where the cut
 * leaves the edge whole. The caller's to delete.
 */
function edgeNotchOf(mf: ManifoldToplevel, cut: PcbBoxCut, edge: readonly { x: number; y: number }[]): CrossSection | null {
  const handles: CrossSection[] = [];
  const keep = (c: CrossSection): CrossSection => { handles.push(c); return c; };
  const section = (pts: readonly { x: number; y: number }[]): CrossSection =>
    keep(new mf.CrossSection([normalizeCcw(pts.map((p) => [p.x, p.y] as Vec2))], 'Positive'));
  try {
    const plan = section(pcbBoxCutPlan(cut));
    const left = keep(section(edge).subtract(plan));
    const r = THIN_WALL_MM / 2;
    const opened = keep(keep(left.offset(-r, 'Round', 2, EDGE_ARC_SEGMENTS)).offset(r, 'Round', 2, EDGE_ARC_SEGMENTS));
    const near = keep(plan.offset(THIN_WALL_MM, 'Round', 2, EDGE_ARC_SEGMENTS));
    const thin = keep(keep(left.subtract(opened)).intersect(near));
    const pieces = thin.decompose();
    handles.push(...pieces);
    const slivers = pieces.filter((p) => p.area() > SLIVER_MIN_MM2);
    if (slivers.length === 0) return null;
    const notch = keep(mf.CrossSection.compose(slivers));
    const corners = keep(plan.intersect(keep(notch.offset(THIN_WALL_MM, 'Round', 2, EDGE_ARC_SEGMENTS))));
    return notch.add(corners);
  } finally {
    disposeAll(...handles);
  }
}

/** The faceplate's cut as one solid in the half's frame (the plate's top at `plateTopZMm`): the box, lifted through
 * all where it swaps, run out through the plate's edge (`edge`, its outline in plan) where it would leave a sliver
 * (`edgeNotchOf`, the notch over the box's height), its run along its mouth past the plate (`pcbRunSolid`, lifted as
 * the box is), and each port's cutter (`cuttersOf`) read against `plate` (the
 * faceplate as built, in the half's frame) with the box taken out, so the sliver rule reads the faceplate's own faces.
 * A cut of its ports alone (`portOnly`) is its ports' cutters read against `plate`; `null` where none is made. The
 * caller's to delete. */
export function pcbBoxCutter(
  mf: ManifoldToplevel, cut: PcbBoxCut, plateTopZMm: number, plate: Manifold, edge: readonly { x: number; y: number }[],
): Manifold | null {
  if (cut.portOnly) {
    const place = placeOf(cut);
    return cuttersOf(mf, plate, cut.openings, place, {}, cut.name).cutter;
  }
  const raise = cut.throughAll ? Math.max(0, plateTopZMm + THROUGH_PAST_TOP_MM - cut.topZ) : 0;
  const place = placeOf(cut);
  const shaped = boxSolid(mf, cut.outline, cut.lo, cut.hi, place, raise);
  const notch = edgeNotchOf(mf, cut, edge);
  let box = shaped;
  if (notch) {
    const run = notch.extrude(cut.topZ + raise - cut.floorZ);
    const placed = run.translate(0, 0, cut.floorZ);
    box = mf.Manifold.union([shaped, placed]);
    disposeAll(notch, run, placed, shaped);
  }
  const run = pcbRunSolid(mf, cut, plate, raise);
  if (run) {
    const held = box;
    box = mf.Manifold.union([held, run.solid]);
    disposeAll(held, run.solid);
  }
  if (cut.openings.length === 0) return box;
  const boxed = plate.subtract(box);
  const ported = cuttersOf(mf, boxed, cut.openings, place, {}, cut.name);
  boxed.delete();
  if (!ported.cutter) return box;
  try {
    return mf.Manifold.union([box, ported.cutter]);
  } finally {
    box.delete();
    ported.cutter.delete();
  }
}

/** The cut's fields as the plate's stamp reads them. */
export const pcbBoxCutKey = (cut: PcbBoxCut, q: (n: number) => string): string =>
  `m${[cut.x, cut.y, cut.z, cut.rotationRad, cut.topZ, cut.floorZ, ...cut.outline.min, ...cut.outline.max, ...cut.lo, ...cut.hi, ...(cut.run ? [...cut.run.mouth, cut.run.cornerMm] : [])].map(q).join(',')},${cut.portOnly ? 'ports' : cut.throughAll ? 'through' : 'pocket'},`
  + cut.openings.map((o) => [...o.faceCentreMm, ...o.axis, ...o.widthAxis, o.holeStartBehindFaceMm, ...o.profile.sizeMm, o.profile.cornerMm, o.profile.clearanceMm].map(q).join(',')).join(';');

/** The cut's plan in the half's frame: the box's widest section, or of the box's section over `o` (the run's). */
function pcbBoxCutPlan(cut: PcbBoxCut, o: PartBoxMm = cut.outline): { x: number; y: number }[] {
  const m = placeOf(cut);
  const { lo, hi } = cut;
  const pts = [[o.min[0] - lo[0], o.min[1] - lo[1]], [o.max[0] + hi[0], o.min[1] - lo[1]], [o.max[0] + hi[0], o.max[1] + hi[1]], [o.min[0] - lo[0], o.max[1] + hi[1]]];
  return convexHull2D(pts.map(([x, y]) => { const v = new THREE.Vector3(x, y, 0).applyMatrix4(m); return { x: v.x, y: v.y }; }));
}

/** A port's cutter runs this far out along its axis in plan for what the screws keep off, mm: past the edge of every
 * case a half prints, as the cutter itself runs out through all. */
const PORT_RUN_KEEP_OUT_MM = 500;

/** A run reaches this far past the case's outer face along its mouth, so it passes clean through, mm. */
const RUN_PAST_CASE_MM = 1.0;

/** The axis of the outline's frame a cut runs out along (THE RUN: its mouth's larger plan component) and the way
 * along it; `null` with no mouth, or on a cut of its ports alone (no box, no run). */
function runAxisOf(cut: PcbBoxCut): { k: 0 | 1; sign: 1 | -1 } | null {
  if (cut.portOnly || !cut.run) return null;
  const [x, y] = cut.run.mouth;
  if (Math.hypot(x, y) < 1e-6) return null;
  const k = Math.abs(x) >= Math.abs(y) ? 0 : 1;
  return { k, sign: cut.run.mouth[k] >= 0 ? 1 : -1 };
}

/** The run's outline in the outline's frame: the box's own, from its face on the mouth side to `far` along `axis`. */
function runOutlineOf(cut: PcbBoxCut, axis: { k: 0 | 1; sign: 1 | -1 }, far: number): PartBoxMm {
  const min = [...cut.outline.min] as V3, max = [...cut.outline.max] as V3;
  if (axis.sign > 0) { min[axis.k] = cut.outline.max[axis.k]; max[axis.k] = far; } else { max[axis.k] = cut.outline.min[axis.k]; min[axis.k] = far; }
  return { min, max };
}

/**
 * THE RUN of `cut` (see the header) through `caseSolid` (the walls or the faceplate, the half's frame): the box's
 * section with its clearances (its bottom the body's underside less Below, as the box's) lifted by `raise` as the box is, its four
 * corners rounded by the run's declared radius (`PcbBoxCut.run`), from the part's face on the mouth side out to `RUN_PAST_CASE_MM` past the case's
 * farthest reach along the mouth, and that length from the face. `null` with no run, or where the case reaches no
 * farther than the part's face. The caller's to delete.
 */
function pcbRunSolid(mf: ManifoldToplevel, cut: PcbBoxCut, caseSolid: Manifold, raise: number): { solid: Manifold; lengthMm: number; cornerMm: number } | null {
  const axis = runAxisOf(cut);
  if (!axis || !cut.run) return null;
  const place = placeOf(cut);
  const local = caseSolid.transform(Array.from(place.clone().invert().elements) as unknown as Mat4);
  const reach = local.boundingBox();
  local.delete();
  const face = axis.sign > 0 ? cut.outline.max[axis.k] : cut.outline.min[axis.k];
  const far = axis.sign > 0 ? reach.max[axis.k] + RUN_PAST_CASE_MM : reach.min[axis.k] - RUN_PAST_CASE_MM;
  if ((far - face) * axis.sign <= 0) return null;
  const solid = runSolid(mf, runOutlineOf(cut, axis, far), axis.k, cut.lo, cut.hi, place, raise, cut.run.cornerMm);
  return { solid, lengthMm: Math.abs(far - face), cornerMm: cut.run.cornerMm };
}

/** The run's plan in the half's frame, out along its mouth for `PORT_RUN_KEEP_OUT_MM`, as a port's cutter's run is
 * read for the screws; `null` with no run. */
function pcbRunPlan(cut: PcbBoxCut): { x: number; y: number }[] | null {
  const axis = runAxisOf(cut);
  if (!axis) return null;
  const face = axis.sign > 0 ? cut.outline.max[axis.k] : cut.outline.min[axis.k];
  return pcbBoxCutPlan(cut, runOutlineOf(cut, axis, face + axis.sign * PORT_RUN_KEEP_OUT_MM));
}

/** One port's cutter in plan, the half's frame: the hole's section (its shape's half-extents plus its clearance)
 * carried from where the hole starts behind the connector's face out along the axis for `PORT_RUN_KEEP_OUT_MM`. */
function portRunPlan(cut: PcbBoxCut, o: MountOpening): { x: number; y: number }[] {
  const place = placeOf(cut);
  const a = new THREE.Vector3(...o.axis).normalize();
  const u = new THREE.Vector3(...o.widthAxis).normalize();
  const v = new THREE.Vector3().crossVectors(a, u);
  const { shape, sizeMm, clearanceMm: c } = o.profile;
  const half: [number, number] = shape === 'round' ? [sizeMm[0] / 2 + c, sizeMm[0] / 2 + c] : [sizeMm[0] / 2 + c, sizeMm[1] / 2 + c];
  const corners = [-o.holeStartBehindFaceMm, PORT_RUN_KEEP_OUT_MM].flatMap((t) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) =>
    new THREE.Vector3(...o.faceCentreMm).addScaledVector(a, t).addScaledVector(u, su * half[0]).addScaledVector(v, sv * half[1]).applyMatrix4(place)));
  return convexHull2D(corners.map((p) => ({ x: p.x, y: p.y })));
}

/** What the screws keep their bosses' boxes off for a half's PCB parts, in plan: each part's box (`pcbBoxCutPlan`),
 * its run along its mouth (`pcbRunPlan`) and the run of each of its ports' cutters out through the wall, so no boss
 * stands where a cutter will cut it. */
export function pcbCutKeepOuts(cuts: readonly PcbBoxCut[]): { name: string; partId?: string; plan: { x: number; y: number }[] }[] {
  return cuts.flatMap((cut) => {
    const of = cut.partId ? { partId: cut.partId } : {};
    return [
      ...(cut.portOnly ? [] : [{ name: `${cut.name}'s box`, ...of, plan: pcbBoxCutPlan(cut) }]),
      ...[pcbRunPlan(cut)].flatMap((plan) => (plan ? [{ name: `${cut.name}'s run along its mouth`, ...of, plan }] : [])),
      ...cut.openings.map((o) => ({ name: `${cut.name}'s ${o.name} cutter's run`, ...of, plan: portRunPlan(cut, o) })),
    ];
  });
}

/** The keys whose sockets (each its keep-out's socket tier in plan) stand in the cut or its run, a window through all
 * or a pocket under the plate's top (the socket's band reaches below the pocket's roof): each a collision the bar
 * names. */
export function keysInPcbBoxCut(cut: PcbBoxCut, sockets: readonly SocketCriticalPoints3D[], switchType: SwitchType, socketVariant: string): string[] {
  if (cut.portOnly) return [];
  const windows = [pcbBoxCutPlan(cut), ...[pcbRunPlan(cut)].flatMap((plan) => (plan ? [plan] : []))];
  return sockets.filter((s) => {
    const tier = keyKeepOutBox(s, switchType, socketVariant).socket;
    if (!tier) return false;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const v = new THREE.Vector3(sx * tier.halfXMm, sy * tier.halfYMm, 0).applyMatrix4(s.worldMatrix);
      return { x: v.x, y: v.y };
    });
    const tierPlan = convexHull2D(corners);
    return windows.some((window) => convexOverlap(window, tierPlan));
  }).map((s) => s.keyId);
}

/**
 * THE WALLS a half's PCB parts reach, cut (`geo`, the half's frame, which is the build frame of a flat half): each
 * part's box as it stands (sideways by its clearance) where it takes any of the walls, its run along its mouth out
 * through them (`pcbRunSolid`), then each port's cutter through all (`cuttersOf`, the sliver rule, the baseplate refused) on `at`, and the pieces the cuts leave standing free
 * dropped (`dropIslands`). A new geometry in `geo`'s place only where
 * something was cut (the caller disposes `geo` then); one line per cut for the log, and the bar's line, with its part,
 * for each cutter not cut and one (no part) for the pieces dropped.
 */
export function wallsWithPcbCuts(
  mf: ManifoldToplevel | null | undefined, geo: THREE.BufferGeometry, cuts: readonly PcbBoxCut[] | null | undefined, at: CutterCase,
): { geometry: THREE.BufferGeometry; lines: string[]; misfits: PcbCutFailure[] } {
  if (!mf || !cuts?.length) return { geometry: geo, lines: [], misfits: [] };
  const lines: string[] = [];
  const misfits: PcbCutFailure[] = [];
  let walls = bufferGeometryToManifold(geo, mf);
  const swap = (next: Manifold): void => { walls.delete(); walls = next; };
  let changed = false;
  try {
    for (const cut of cuts) {
      const place = placeOf(cut);
      const box = cut.portOnly ? null : boxSolid(mf, cut.outline, cut.lo, cut.hi, place, 0);
      if (box) {
        try {
          const taken = walls.intersect(box);
          const takenMm3 = taken.getProperties().volume;
          taken.delete();
          if (takenMm3 > MEETS_MIN_MM3) {
            swap(walls.subtract(box));
            changed = true;
            lines.push(`${cut.name}: its box cuts the walls sideways by its clearance (${takenMm3.toFixed(1)} mm3 of them)`);
          }
        } finally {
          box.delete();
        }
      }
      const run = pcbRunSolid(mf, cut, walls, 0);
      if (run) {
        try {
          const taken = walls.intersect(run.solid);
          const takenMm3 = taken.getProperties().volume;
          taken.delete();
          if (takenMm3 > MEETS_MIN_MM3) {
            swap(walls.subtract(run.solid));
            changed = true;
            lines.push(`${cut.name}: its box runs out along its mouth through the walls, its section's corners r ${run.cornerMm.toFixed(2)}, ${run.lengthMm.toFixed(2)} mm from its face to ${RUN_PAST_CASE_MM.toFixed(1)} mm past the case's outer face (${takenMm3.toFixed(1)} mm3 of them)`);
          }
        } finally {
          run.solid.delete();
        }
      }
      const ported = cuttersOf(mf, walls, cut.openings, place, at, cut.name);
      lines.push(...ported.lines.map((l) => `${cut.name}: ${l}`));
      if (ported.misfit) misfits.push(failureOf(ported.misfit, cut.partId));
      if (ported.cutter) {
        swap(walls.subtract(ported.cutter));
        ported.cutter.delete();
        changed = true;
      }
    }
    const kept = dropIslands(walls);
    if (kept !== walls) {
      swap(kept);
      changed = true;
    }
    if (!changed) return { geometry: geo, lines, misfits };
    const indexed = manifoldMeshToBufferGeometry(walls.getMesh());
    const out = indexed.index ? indexed.toNonIndexed() : indexed;
    if (out !== indexed) indexed.dispose();
    out.computeVertexNormals();
    return { geometry: out, lines, misfits };
  } finally {
    walls.delete();
  }
}
