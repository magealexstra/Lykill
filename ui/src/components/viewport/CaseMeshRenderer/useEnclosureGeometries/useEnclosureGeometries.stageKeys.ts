/**
 * useEnclosureGeometries.stageKeys.ts -- THE STAGE KEYS of a flat half: each stage is keyed on the numbers it reads,
 * compared before it is built, in the one stage cache both engines keep (`createSculptedStageCache`,
 * `sculptedEdits.rebuild.ts`), one per half. A stage whose key holds hands back the value it built; nothing is built
 * to find out.
 *
 * WHAT A STAGE READS (`stageReadsOf`): its input as plain data, walked whole. Every number is read exactly, but a
 * point's coordinates (a plain object with numeric `x` and `y`, a `THREE.Vector2` or `Vector3`) are the stage's
 * MEASURE: on screen a stage is kept while every point it reads stands within `SCREEN_KEEP_MM` of where it stood when
 * the stage was built and everything else is the same to the letter (`movedMm`). The measure is taken against what the
 * kept value was BUILT FOR, never against the last edit, so small moves do not add up. A typed array is read by its
 * bytes; an object of any other class, and a function, by its identity. A name of the sockets (`derivationKey`) is not
 * read: it moves with any key and no stage builds anything from it.
 *
 * THE SIDE'S REACH (`sideStageInputOf`): the side reads a key's footprint and its keep-out tiers only where something
 * it builds can come near them, so a key moved inside the board does not move its key. A piece is in reach when it
 * comes within the side's band of the wall's outer face (the plate outline, the derived outline under it, the screws'
 * line): a boss stands at its inset from the wall and reads a footprint within its radius, a baseplate boss's
 * envelope its drafted top radius and the web's clearance (`sideReachMm`); within that band of a placed screw; or, a
 * keep-out tier, over a seated part's plans (`partReachPlans`: its room and its sleeve on its seat), with the lean of
 * the draft's face for a seat the read settles lower. The seats are resolved in plan as the read resolves them, at
 * the asked floor. With a hand-edited wall bottom every piece is in reach.
 *
 * THE BUILT HOLES: the PCB's mounting holes a stage reads are the built ones (`withBuiltHoles`, the boundary of the side's
 * input), so the read and the hardware step are keyed by which holes stand; the walls step and the growth read none and
 * are not.
 *
 * THE EXPORT IS BUILT FROM SCRATCH: while an export waits (`geometryStore.caseFromScratch`) the half's cache is
 * emptied once and no stage is kept by its measure, so what is written is built for exactly the inputs.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGeometryStore } from '@/stores/geometryStore';
import { createSculptedStageCache, SCREEN_KEEP_MM, type SculptedStageCache, type StageRun } from '../../sculpted/sculptedEdits';
import { WEB_KEEP_OUT_CLEARANCE_MM } from '../../enclosure/wallBossGenerator';
import { SLEEVE_RULE } from '../../mountToWall/mountToWall.sleeve';
import type { MountToWallInput } from '../../mountToWall/mountToWall.types';
import { keepOutFootprint, roomBoxOf } from '../../mountToWall/mountToWall.box';
import { loopEditsSignature, type LoopPoint } from '../../shell/shellEdits';
import type { KeepOutPrism } from '../../shell/shellKeepOut';
import { resolveHalfScrewFrame } from './useEnclosureGeometries.sideBuilder/useEnclosureGeometries.sideBuilder.fasteners';
import { halfRingsAt } from './useEnclosureGeometries.sideBuilder/useEnclosureGeometries.sideBuilder.walls';
import { flatPartSeats } from './useEnclosureGeometries.sideBuilder/useEnclosureGeometries.sideBuilder.mount';
import {
  buildSideHardware, buildSideWalls, meetHalf, planMetHalf, readHalf, sideEnclosureOf,
  type HalfMeet, type HalfRead, type SideEnclosureInput, type SideEnclosureResult,
} from './useEnclosureGeometries.sideBuilder';
import type { HalfScrewFrame } from './useEnclosureGeometries.sideBuilder/useEnclosureGeometries.sideBuilder.types';
import { distanceToLoop, insideLoop } from '../../shell/outline2d';

/** A half's stage cache and whether a stage may be kept by its measure (the screen's build; not while an export
 * waits). A new object each time the cache is emptied, so the memos over it run again. */
export interface FlatStages {
  cache: SculptedStageCache;
  screen: boolean;
}

/** One flat half's stage cache, emptied when an export starts to wait. */
export function useFlatStages(): FlatStages {
  const fromScratch = useGeometryStore((st) => st.caseFromScratch);
  const held = useRef<{ cache: SculptedStageCache; generation: number; fromScratch: boolean } | null>(null);
  if (held.current === null) held.current = { cache: createSculptedStageCache(), generation: 0, fromScratch: false };
  const h = held.current;
  if (fromScratch && !h.fromScratch) {
    h.cache.clear();
    h.generation += 1;
  }
  h.fromScratch = fromScratch;
  const { cache, generation } = h;
  // `generation` counts the emptyings: a new one makes a new object.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => ({ cache, screen: !fromScratch }), [cache, generation, fromScratch]);
}

/** What a stage reads: every value but the points, as text, and the points' coordinates, three a point. */
export interface StageReads {
  fixed: string;
  points: Float64Array;
}

/** Names no stage builds anything from. */
const NOT_READ = new Set(['derivationKey', 'plateDerivationKey']);

const identities = new WeakMap<object, number>();
let nextIdentity = 1;
const identityOf =(o: object): number => {
  let id = identities.get(o);
  if (id === undefined) {
    id = nextIdentity++;
    identities.set(o, id);
  }
  return id;
};

/** FNV-1a over `bytes`, folded into `hash`. */
function foldBytes(hash: number, bytes: Uint8Array): number {
  let h = hash;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

function foldText(hash: number, text: string): number {
  let h = hash;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

function walk(value: unknown, fixed: string[], points: number[]): void {
  if (value === null) { fixed.push('n'); return; }
  switch (typeof value) {
    case 'undefined': fixed.push('u'); return;
    case 'number': fixed.push(String(value)); return;
    case 'string': fixed.push(JSON.stringify(value)); return;
    case 'boolean': fixed.push(value ? 't' : 'f'); return;
    case 'bigint': fixed.push(`${value}n`); return;
    case 'function': fixed.push(`#${identityOf(value)}`); return;
    case 'symbol': fixed.push(String(value)); return;
    default: break;
  }
  const o = value as object;
  if (ArrayBuffer.isView(o)) {
    fixed.push(`b${o.byteLength}:${foldBytes(0x811c9dc5, new Uint8Array(o.buffer, o.byteOffset, o.byteLength)).toString(16)}`);
    return;
  }
  if (Array.isArray(o)) {
    fixed.push('[');
    for (const item of o) walk(item, fixed, points);
    fixed.push(']');
    return;
  }
  const proto = Object.getPrototypeOf(o);
  if (proto !== Object.prototype && proto !== null && !(o instanceof THREE.Vector2) && !(o instanceof THREE.Vector3)) {
    fixed.push(`#${identityOf(o)}`);
    return;
  }
  const rec = o as Record<string, unknown>;
  const isPoint = typeof rec.x === 'number' && typeof rec.y === 'number';
  const hasZ = isPoint && typeof rec.z === 'number';
  fixed.push(isPoint ? (hasZ ? '{P3' : '{P2') : '{');
  for (const key of Object.keys(rec).sort()) {
    if (NOT_READ.has(key) || (isPoint && (key === 'x' || key === 'y' || (hasZ && key === 'z')))) continue;
    fixed.push(key);
    walk(rec[key], fixed, points);
  }
  fixed.push('}');
  if (isPoint) points.push(rec.x as number, rec.y as number, hasZ ? rec.z as number : 0);
}

/** What `value` reads, as a stage compares it (see the header). */
export function stageReadsOf(value: unknown): StageReads {
  const fixed: string[] = [];
  const points: number[] = [];
  walk(value, fixed, points);
  return { fixed: fixed.join('\u001f'), points: Float64Array.from(points) };
}

/** The exact key of `reads`: equal only when every value and every point is the same. */
function keyOf(reads: StageReads): string {
  const pointsHash = foldBytes(0x811c9dc5, new Uint8Array(reads.points.buffer, reads.points.byteOffset, reads.points.byteLength));
  return `${reads.points.length}:${pointsHash.toString(16)}:${foldText(0x811c9dc5, reads.fixed).toString(16)}:${reads.fixed.length}`;
}

/** How far the points of `now` stand from those of `builtFor`, mm: the farthest point's distance, `Infinity` where
 * anything else differs. */
function movedMm(builtFor: StageReads, now: StageReads): number {
  if (builtFor.fixed !== now.fixed || builtFor.points.length !== now.points.length) return Infinity;
  const a = builtFor.points;
  const b = now.points;
  let farthest = 0;
  for (let i = 0; i < a.length; i += 3) {
    farthest = Math.max(farthest, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]));
  }
  return farthest;
}

/**
 * The stage `name` of a half: the value it built for `reads` and `deps` (the stages before it, by identity), kept
 * when its key holds; a stage that reads no other stage is kept on screen too while what it reads stands within
 * `SCREEN_KEEP_MM` of what it was built for. Else `compute()`, whose value is then kept in its place.
 */
export function keptStage<T>(stages: FlatStages, name: string, reads: StageReads, deps: readonly unknown[], compute: () => T): StageRun<T> {
  return stages.cache.stage<T, StageReads>(name, keyOf(reads), deps, compute,
    stages.screen && deps.length === 0 ? { reads, movedMm: (builtFor) => movedMm(builtFor, reads) } : undefined);
}

/** The exact key of what `value` reads, for a stage keyed by it alone (an effect's). */
export const stageKeyOf = (value: unknown): string => keyOf(stageReadsOf(value));

/** The exact key of everything the side's input holds, the board and the module by identity: the walls' stamp
 * (`useEnclosureGeometries.walls.hook.ts`), which no stage's reach narrows. */
export function sideInputKeyOf(input: SideEnclosureInput, rest: unknown): string {
  return stageKeyOf({
    input: {
      ...input,
      boardMetadata: input.boardMetadata ? { board: identityOf(input.boardMetadata) } : null,
      mf: input.mf ? { module: identityOf(input.mf) } : null,
    },
    rest,
  });
}

/** The wall's outer face as the side takes it: the plate outline, the derived outline under it, the screws' line. */
const sideLoops = (input: SideEnclosureInput) => [input.faceplateContour2D, input.plateEdit?.derivedOuter, input.screwOuter];

/** THE READ (`readHalf`) of the side's input, under the key of what it reads (`sideStageInputOf`). */
export function readStage(stages: FlatStages, input: SideEnclosureInput): StageRun<HalfRead> {
  return keptStage(stages, 'read', stageReadsOf(sideStageInputOf(input, sideLoops(input), 'room', true)), [], () => readHalf(input));
}

/** What the hardware step reads of a read (`buildSideHardware`): the plan's rings, holes, skips and the boss wall, the
 * input with the tiers its sleeves can reach, and the parts as seated. */
function sideHardwareReadsOf(read: HalfRead): StageReads {
  const plan = read.plan;
  return stageReadsOf(plan && {
    frame: plan.rings.frame, floorDatumZ: plan.rings.floorDatumZ, rings: plan.rings.rings,
    baseHoles: plan.baseHoles, faceHoles: plan.faceHoles, skips: [plan.check.skipBaseplate, plan.check.skipFaceplate], bossWall: plan.bossWall,
    input: { ...(sideStageInputOf(read.input, sideLoops(read.input), 'sleeve', true) as object), wallHoles: null }, seats: read.seats,
  });
}

/** What the side's assembly reads of a read (`sideEnclosureOf`): its rings, its plan less the screw rule's closure
 * (the plan's frame and keep-outs, both read, make it), its drop. */
function sideAssemblyReadsOf(read: HalfRead): StageReads {
  const r = read.rings;
  return stageReadsOf({
    rings: r && { frame: r.frame, floorDatumZ: r.floorDatumZ, contour: r.contour, rings: r.rings },
    plan: read.plan && { ...read.plan, rings: null, bossTaken: null }, raiseMm: read.raiseMm,
  });
}

/** THE MEET (`meetHalf`): `read` at the floor the halves meet on, lifted `liftMm` (none: not lifted). */
export function meetStage(stages: FlatStages, read: HalfRead, liftMm: number | null): StageRun<HalfMeet> {
  return keptStage(stages, 'meet', stageReadsOf(liftMm), [read], () => meetHalf(read, liftMm));
}

/** THE MEET AGAIN (`meetHalf`): `read` `liftMm` under its asked floor (none: its own read's floor), for the read's
 * `line`; a stage of its own, so the first meet stays kept beside it. */
export function meetAgainStage(stages: FlatStages, read: HalfRead, liftMm: number | null, line: string): StageRun<HalfMeet> {
  return keptStage(stages, 'meetAgain', stageReadsOf({ liftMm, line }), [read], () => meetHalf(read, liftMm, line));
}

/** THE ANSWER (`planMetHalf`): the met read planned on its own outline, kept while its meet is. `name`: the round's
 * stage (`answer`, or `answerAgain` on the meet again), so the first round's stays kept beside the second's. */
export function answerStage(stages: FlatStages, meet: HalfMeet, name = 'answer'): StageRun<HalfRead> {
  return keptStage(stages, name, stageReadsOf(null), [meet], () => planMetHalf(meet));
}

/** The side on the answer `a`: the walls step, the hardware step on the walls and the side assembled from the three,
 * each under the key of what it reads. */
export function sideStages(stages: FlatStages, a: HalfRead): { enclosure: SideEnclosureResult; runs: Record<string, boolean> } {
  const walls = keptStage(stages, 'walls', sideWallsReadsOf(a), [], () => buildSideWalls(a));
  const hardware = keptStage(stages, 'hardware', sideHardwareReadsOf(a), [walls.value], () => buildSideHardware(a, walls.value));
  const side = keptStage(stages, 'side', sideAssemblyReadsOf(a), [walls.value, hardware.value], () => sideEnclosureOf(a, walls.value, hardware.value));
  return { enclosure: side.value, runs: { walls: walls.reused, hardware: hardware.reused, side: side.reused } };
}

/** What the walls step reads of a read (`buildSideWalls`): the rings and the floor, the frame's numbers the loft and the
 * seat walls take, the plate's two heights, the parts with their seats on the walls in plan, and the wall holes it cuts.
 * The hardware step reads the walls it is handed, never the holes. */
function sideWallsReadsOf(read: HalfRead): StageReads {
  const r = read.rings;
  return stageReadsOf(r && {
    frame: {
      wallThicknessMm: r.frame.wallThicknessMm, baseplateThicknessMm: r.frame.baseplateThicknessMm, baseplateTopZ: r.frame.baseplateTopZ,
      topZ: r.frame.topZ, tanDraft: r.frame.tanDraft, draftDropMm: r.frame.draftDropMm,
    },
    floorDatumZ: r.floorDatumZ, outerContour: r.outerContour, rings: r.rings,
    socketMountZ: read.input.socketMountZ, faceplateBottomZ: read.input.faceplateBottomZ,
    faceplateTopZ: read.input.faceplateTopZ, headPad: read.input.faceplateHeadPad, capFloors: read.input.capFloors,
    seats: read.seats, seatWalls: read.seatWalls && { seatFloorZ: read.seatWalls.seatFloorZ, mesh: read.seatWalls.mesh },
    wallHoles: read.input.wallHoles ?? null,
  });
}

/** A piece the side may read: a footprint or a keep-out tier's loop, its centre and the radius that holds it. */
interface Piece {
  cx: number;
  cy: number;
  radiusMm: number;
}

const pieceOf = (loop: readonly LoopPoint[]): Piece => {
  const cx = loop.reduce((a, p) => a + p.x, 0) / Math.max(1, loop.length);
  const cy = loop.reduce((a, p) => a + p.y, 0) / Math.max(1, loop.length);
  return { cx, cy, radiusMm: Math.max(0, ...loop.map((p) => Math.hypot(p.x - cx, p.y - cy))) };
};

/** The side's band in from the wall's outer face, mm: the farthest a boss it places reaches a footprint or a keep-out
 * tier from that face, with the screen's tolerance on both and a margin for the floor the read settles on. */
const REACH_MARGIN_MM = 2.0;
function sideReachMm(frame: HalfScrewFrame): number {
  const radiusMm = Math.max(frame.socketClearRadiusMm, frame.bossRadiusMm, frame.baseBossRadiusMm + frame.baseColumnHeightMm * frame.tanDraft);
  return Math.max(frame.bossInsetMm, frame.baseplateInsetMm) + radiusMm + WEB_KEEP_OUT_CLEARANCE_MM + 2 * SCREEN_KEEP_MM + REACH_MARGIN_MM;
}

/** A seated part's plans the side reads the keys' tiers over, on its seat: the room the read asks for it
 * (`flatPartRoomRaise`: its box as its room reads it) and its sleeve (`sleevesFor`: the tube about its band, the
 * sleeve's wall out from the band, from its end face to past the band's back). */
function partReachPlans(mount: MountToWallInput, datumZ: number, room: boolean): LoopPoint[][] {
  const seat = mount.resolved?.seat;
  if (!seat) return [];
  const report = { datumZ, seat };
  const plans: LoopPoint[][] = [];
  if (room && mount.keepOut) plans.push(keepOutFootprint({ box: mount.box, keepOut: roomBoxOf(mount, mount.keepOut) }, report, false));
  const band = mount.band;
  if (band) {
    const out = SLEEVE_RULE.wallMm;
    const sleeve = {
      min: [band.centre[0] - band.widthMm / 2 - out, band.centre[1] - band.heightMm / 2 - out, Math.min(band.faceZ, mount.box.min[2]) - out] as [number, number, number],
      max: [band.centre[0] + band.widthMm / 2 + out, band.centre[1] + band.heightMm / 2 + out, band.backZ + SLEEVE_RULE.pastBandMm + out] as [number, number, number],
    };
    plans.push(keepOutFootprint({ box: mount.box, keepOut: sleeve }, report, false));
  }
  return plans;
}

/** Where the side can read a piece: within `bandMm` of a loop, or within `planMm` of a plan (or in it). */
interface SideReach {
  loops: ReadonlyArray<readonly LoopPoint[]>;
  bandMm: number;
  plans: ReadonlyArray<readonly LoopPoint[]>;
  planMm: number;
}

const inReach = (piece: Piece, reach: SideReach): boolean =>
  reach.loops.some((loop) => distanceToLoop(loop, piece.cx, piece.cy) - piece.radiusMm <= reach.bandMm)
  || reach.plans.some((plan) => plan.length >= 3
    && (insideLoop(plan, piece.cx, piece.cy) || distanceToLoop(plan, piece.cx, piece.cy) - piece.radiusMm <= reach.planMm));

/** Which of a part's plans a stage reads the keys' tiers over: none (the growth), the room and the sleeve (the read),
 * the sleeve alone (the hardware step). */
type PartReach = 'none' | 'room' | 'sleeve';

/**
 * What a stage of the side reads of `input`, to walk for its key: the input with the footprints and the keep-out
 * tiers it can reach alone (see the header), the board by its identity. `loops`: the wall's outer face as the stage
 * takes it; `parts`: which of the parts' plans it reads the tiers over; `holes`: whether the stage reads the PCB's
 * built mounting holes (`withBuiltHoles`). A stage that reads none is not keyed by them, so a hole set built or not
 * built does not run it again.
 */
export function sideStageInputOf(
  input: SideEnclosureInput, loops: ReadonlyArray<readonly LoopPoint[] | null | undefined>, parts: PartReach, holes: boolean,
): unknown {
  const wallLoops = loops.filter((loop): loop is readonly LoopPoint[] => !!loop && loop.length >= 3);
  const everything = loopEditsSignature(input.wallBottom?.edits ?? null) !== 'none';
  const frame = resolveHalfScrewFrame(input);
  const bandMm = sideReachMm(frame);
  // A placed screw is a loop of one point: its boss reaches the band's width round it.
  const placed = [...(input.fasteners ?? []), ...(input.baseplateFasteners ?? [])].map((f) => [{ x: f.x, y: f.y }]);
  const contour = input.faceplateContour2D;
  const rings = parts !== 'none' && contour && contour.length >= 3 && input.mounts?.length ? halfRingsAt(input, contour, input.floorDatumZ) : null;
  const seated = rings ? flatPartSeats(rings, input.mounts, input.faceplateBottomZ).mounts : [];
  const partPlans = rings ? seated.flatMap((m) => partReachPlans(m, rings.frame.baseplateTopZ, parts === 'room')) : [];
  // A seat the read settles lower stands out along the draft's face by at most the face's whole lean.
  const planMm = 2 * SCREEN_KEEP_MM + REACH_MARGIN_MM + frame.draftDropMm * frame.tanDraft;
  const footprintReach: SideReach = { loops: [...wallLoops, ...placed], bandMm, plans: [], planMm };
  const tierReach: SideReach = { loops: [...wallLoops, ...placed], bandMm, plans: partPlans, planMm };
  const footprints = input.socketFootprints ?? null;
  const keptFootprint = footprints ? footprints.map((loop) => everything || inReach(pieceOf(loop), footprintReach)) : [];
  const prisms: ReadonlyArray<KeepOutPrism> | null = input.keepOutPrisms;
  return {
    ...input,
    pcbBoundary: input.pcbBoundary && !holes ? { ...input.pcbBoundary, mountingHoles: [] } : input.pcbBoundary,
    boardMetadata: input.boardMetadata ? { board: identityOf(input.boardMetadata) } : null,
    mf: input.mf ? { module: identityOf(input.mf) } : null,
    socketFootprints: footprints ? footprints.filter((_, i) => keptFootprint[i]) : null,
    socketKeepOutBottomZs: input.socketKeepOutBottomZs ? input.socketKeepOutBottomZs.filter((_, i) => keptFootprint[i]) : null,
    keepOutPrisms: prisms ? prisms.filter((prism) => everything || inReach(pieceOf(prism.loop), tierReach)) : null,
  };
}
