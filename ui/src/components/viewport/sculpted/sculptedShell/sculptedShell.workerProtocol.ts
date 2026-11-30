/**
 * sculptedShell.workerProtocol.ts -- what crosses between the main thread and the sculpted build's worker: the
 * messages, the jobs and their results, and the two conversions the crossing needs.
 *
 *   - The sockets are not plain data (`SocketCriticalPoints3D` holds three.js vectors, an Euler and a
 *     matrix, whose methods a structured clone drops), so they cross as number arrays
 *     (`encodeSculptedSockets`) and are rebuilt in the worker (`decodeSculptedSockets`), value for value.
 *   - Every result goes back with its typed arrays transferred (`transferableCopy`): the worker copies
 *     them first, because its stage cache and its last builds still hold the originals, and hands the
 *     copies over, so the main thread receives them without a copy of its own. The walk refuses a
 *     function, a WASM handle or a class instance, so a result that is not plain data fails loudly.
 *   - A failed job or template crosses as its text and the keys its error names (`errorOnWire`: a `KeyNamedError`'s
 *     `keyIds`), and the client rebuilds the typed error (`errorFromWire`), so the bar's line carries those keys.
 *
 * Main thread to worker: `template` (a half's socket assets, the GLB bytes only when the worker does not
 * hold that set yet) and `job` (one at a time, `sculptedShell.workerClient.ts`). Worker to main thread:
 * `template` (made, or its error) and `job` (the result, or the error). Every job carries its half and the template it was
 * asked against; the worker answers a job whose template it does not hold with `null`.
 *
 * Pure: no store, no React, no worker globals. Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { HalfHeightRead } from './sculptedShell.storedHeight';
import type { SwitchType } from '@/types/keyboardTypes';
import type { SculptedFootprintLoop } from '@/stores/geometryStore';
import type { ExportShellChecks, TopologyCheckResult } from '../../shell/shellChecks';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import type { SculptedBaseplate, SculptedBaseplateVerdict } from '../sculptedBaseplate';
import type { SculptedEditInputs } from '../sculptedEdits';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import type { SculptedShellBaseplateInput } from './sculptedShell.mounting';
import type { MountToWallInput } from '../../mountToWall/mountToWall.types';
import { KeyNamedError, keyIdsOf } from '../../validation/keyNamedError';
import type { SculptedCoarseShell, SculptedShellFlange, SculptedShellHoles } from './sculptedShell.buildTypes';

export type SculptedSide = 'left' | 'right';

type Vec3Tuple = [number, number, number];

/** A socket as it crosses: every three.js value as its numbers. */
export interface WireSocket extends Omit<
  SocketCriticalPoints3D,
  'worldPosition' | 'worldRotation' | 'worldMatrix' | 'topCollar' | 'botCollar' | 'topCollarLoop' | 'botCollarLoop'
> {
  worldPosition: Vec3Tuple;
  worldRotation: [number, number, number, THREE.EulerOrder];
  worldMatrix: number[];
  topCollar: Vec3Tuple[];
  botCollar: Vec3Tuple[];
  topCollarLoop?: Vec3Tuple[];
  botCollarLoop?: Vec3Tuple[];
}

const vec = (v: THREE.Vector3): Vec3Tuple => [v.x, v.y, v.z];
const unvec = (t: Vec3Tuple): THREE.Vector3 => new THREE.Vector3(t[0], t[1], t[2]);

export function encodeSculptedSockets(sockets: SocketCriticalPoints3D[]): WireSocket[] {
  return sockets.map((s) => {
    const { worldPosition, worldRotation, worldMatrix, topCollar, botCollar, topCollarLoop, botCollarLoop, ...rest } = s;
    return {
      ...rest,
      worldPosition: vec(worldPosition),
      worldRotation: [worldRotation.x, worldRotation.y, worldRotation.z, worldRotation.order],
      worldMatrix: worldMatrix.toArray(),
      topCollar: topCollar.map(vec),
      botCollar: botCollar.map(vec),
      ...(topCollarLoop ? { topCollarLoop: topCollarLoop.map(vec) } : {}),
      ...(botCollarLoop ? { botCollarLoop: botCollarLoop.map(vec) } : {}),
    };
  });
}

export function decodeSculptedSockets(wire: WireSocket[]): SocketCriticalPoints3D[] {
  return wire.map((w) => {
    const { worldPosition, worldRotation, worldMatrix, topCollar, botCollar, topCollarLoop, botCollarLoop, ...rest } = w;
    const corners = (c: Vec3Tuple[]) => c.map(unvec) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    return {
      ...rest,
      worldPosition: unvec(worldPosition),
      worldRotation: new THREE.Euler(worldRotation[0], worldRotation[1], worldRotation[2], worldRotation[3]),
      worldMatrix: new THREE.Matrix4().fromArray(worldMatrix),
      topCollar: corners(topCollar),
      botCollar: corners(botCollar),
      ...(topCollarLoop ? { topCollarLoop: topCollarLoop.map(unvec) } : {}),
      ...(botCollarLoop ? { botCollarLoop: botCollarLoop.map(unvec) } : {}),
    };
  });
}

// ---- the template

/** One GLB's bytes. */
export interface SculptedGlb { url: string; buffer: ArrayBuffer }

/** A half's socket GLBs: what the worker makes the half's template from (`sculptedShell.template.ts`): every socket file
 * its keys mount, each once (the full case's union). */
export interface SculptedTemplateGlbs {
  bodies: SculptedGlb[];
}

/** A half's template, named: the asset set and the variant on it. */
export interface SculptedTemplateSpec {
  /** The template: the asset set and the variant on it. */
  key: string;
  /** The asset set alone (the GLBs and the switch): a variant change on the same set keeps the bodies. */
  assetKey: string;
  switchType: SwitchType;
  socketVariant: string;
  /** The half's LED orientation: which file of a two-LED socket each key mounts (its placeholder). */
  ledOrientation: 'auto_hand' | 'north' | 'south';
  socketDepthMm: number;
}

/** What the main thread knows of a made template. */
export interface SculptedTemplateMade {
  key: string;
}

// ---- the jobs

/** A coarse build's inputs as they cross (`SculptedCoarseShellInput` less the module, the template and the cache). */
export interface SculptedWireBuildInput {
  sockets: WireSocket[];
  flange: SculptedShellFlange;
  baseplate: SculptedShellBaseplateInput | null;
  switchType: SwitchType;
  /** The board's default cap profile, which a key naming none takes (the export's cap sweep). */
  keycapProfile: string;
  edits: SculptedEditInputs;
  /** The parts on the walls (each one's solid, band, arm roots and seat): seated and checked on the bare walls, set in by
   * the real solid; empty: no part. */
  mounts: MountToWallInput[];
  /** What the half reads of the board's stored height (`SculptedCoarseShellInput.heightRead`); `null` with none. */
  heightRead: HalfHeightRead | null;
  /** The Cutter's holes of the half (`SculptedCoarseShellInput.holes`); `null` with none. */
  holes: SculptedShellHoles | null;
}

export type SculptedJob =
  /** The coarse shell: `live`, the frame (the mounting stage only when the cache holds it); else the complete
   * shell. `stopAfter`: the plate alone, or the walls without the mounting (the stage pills). `dragging`: asked while a
   * live drag runs, so the floor keeps the drag's margin (`SculptedCoarseShellInput.dragging`); the export and the
   * faceplate jobs never do. */
  | { kind: 'build'; live: boolean; dragging: boolean; stopAfter: 'plate' | 'walls' | null; input: SculptedWireBuildInput }
  /** The export's solid (`sculptedExportSolid`), made on a shell the worker builds from nothing: it drops every stage it
   * holds first, so the case written reuses no stage stored before it. */
  | { kind: 'export'; input: SculptedWireBuildInput }
  /** The faceplate test fit (`sculptedFaceplateSolid`): the plate stage's solid with the socket bodies unioned in by the
   * export's own join, built for exactly these inputs on no stage cache, so the half's cache is left as it stands. */
  | { kind: 'faceplate'; input: SculptedWireBuildInput };

export interface SculptedJobEnvelope {
  id: number;
  side: SculptedSide;
  templateKey: string;
  /** The case parts the main thread holds of this half when the job is sent: the `id` of the last it received
   * (`SculptedPartsOnWire`), `null` with none. */
  partsHeld: number | null;
  job: SculptedJob;
}

/** The part of a coarse shell the main thread draws and hands on (store writes, the console, the walls' report): the
 * case as parts, which is what it draws; the one solid stays in the worker, and the baseplate's mesh is the baseplate
 * part. `footprint` is the parts' plan footprint, walked in the worker (`sculptedShell.footprint.ts`). `log` is the
 * build's own lines (the plate's joins and lean, the walls, the hardware), for the dev API's `buildLog` read. */
export type SculptedShellOnScreen = Pick<
  SculptedCoarseShell,
  'side' | 'complete' | 'walls' | 'bosses' | 'parts' | 'mounts' | 'partsWalls' | 'height' | 'keyWell' | 'holeFrames' | 'perimeter' | 'log'
> & { baseplate: Omit<SculptedBaseplate, 'mesh'> | null; footprint: SculptedFootprintLoop[] };

/** A case part as it crosses: its arrays, or `'kept'`: the very part the main thread holds in its place, not sent
 * again. */
export type SculptedPartOnWire = ShellMeshArrays | 'kept';

/** A shell's case parts as they cross, a boss's place in the list its name. `id` names this set: the worker marks a
 * part kept only when the job said the main thread holds the set it last sent (`SculptedJobEnvelope.partsHeld`), so a
 * result that never arrived costs a part sent again and never a part missing. */
interface SculptedPartsOnWire {
  id: number;
  plate: SculptedPartOnWire;
  walls: SculptedPartOnWire | null;
  bosses: SculptedPartOnWire[];
  baseplate: SculptedPartOnWire | null;
}

/** A coarse shell as it crosses: `SculptedShellOnScreen` with its parts as the wire carries them. */
export type SculptedShellOnWire = Omit<SculptedShellOnScreen, 'parts'> & { parts: SculptedPartsOnWire };

interface SculptedExportResult {
  /** The shell the export built, whose parts the main thread draws. */
  shell: SculptedShellOnScreen;
  /** The export's solid (full: the whole GLBs in the slab's holes, the parts' bodies in their sleeves), in the half's own
   * frame. */
  mesh: ShellMeshArrays;
  /** The solid's plan footprint, walked in the worker (`sculptedShell.footprint.ts`). */
  footprint: SculptedFootprintLoop[];
  /** The tripwire: the solid's components and genus against the expected count. */
  tripwire: TopologyCheckResult;
  /** The baseplate's fit against the solid; `null` with the flange on. */
  baseplateVerdict: SculptedBaseplateVerdict | null;
  /** The thin wall and the cap strikes read on the solid (`sculptedExportChecks`). */
  checks: ExportShellChecks;
}

/** The faceplate test fit: the plate with its sockets as one solid, in the half's own frame, and its tripwire. */
interface SculptedFaceplateResult {
  mesh: ShellMeshArrays;
  tripwire: TopologyCheckResult;
}

export interface SculptedJobResults {
  build: SculptedShellOnScreen;
  export: SculptedExportResult;
  faceplate: SculptedFaceplateResult;
}

/** The results as the worker posts them: a shell's parts as the wire carries them; the client hands each on with the
 * parts whole (`SculptedJobResults`). */
export interface SculptedJobResultsOnWire {
  build: SculptedShellOnWire;
  export: Omit<SculptedExportResult, 'shell'> & { shell: SculptedShellOnWire };
  faceplate: SculptedFaceplateResult;
}

// ---- the messages

export type SculptedToWorker =
  /** `glbs` `null`: the worker holds this asset set already. */
  | { kind: 'template'; side: SculptedSide; spec: SculptedTemplateSpec; glbs: SculptedTemplateGlbs | null }
  | { kind: 'job'; envelope: SculptedJobEnvelope };

/** A failed job or template as it crosses: the error's text, and the keys it names (`KeyNamedError.keyIds`; none for an
 * error that names none), so the main thread rebuilds the typed error (`errorFromWire`). */
export interface SculptedErrorOnWire {
  error: string;
  keyIds: string[];
}

export type SculptedFromWorker =
  | { kind: 'template'; side: SculptedSide; key: string; made: SculptedTemplateMade | null; error: SculptedErrorOnWire | null }
  /** `fatal`: the worker's module aborted; the client recreates the worker. */
  | { kind: 'job'; id: number; side: SculptedSide; result: unknown; error: SculptedErrorOnWire | null; fatal: boolean };

// ---- the crossing

/**
 * A deep copy of `value` whose typed arrays are fresh, with their buffers listed for transfer. Plain objects and
 * arrays are walked; a function, a WASM handle (an object with `$$`) or an instance of any other class throws,
 * naming its path. A shared reference stays shared.
 */
export function transferableCopy<T>(value: T): { value: T; transfer: ArrayBuffer[] } {
  const transfer: ArrayBuffer[] = [];
  const seen = new Map<object, unknown>();
  const walk = (v: unknown, path: string): unknown => {
    if (v === null || typeof v !== 'object') {
      if (typeof v === 'function') throw new Error(`sculpted worker: a function at ${path} cannot cross`);
      return v;
    }
    const known = seen.get(v);
    if (known !== undefined) return known;
    if (ArrayBuffer.isView(v)) {
      if (v instanceof DataView) throw new Error(`sculpted worker: a DataView at ${path} cannot cross`);
      const copy = (v as unknown as { slice(): ArrayBufferView }).slice();
      transfer.push(copy.buffer as ArrayBuffer);
      seen.set(v, copy);
      return copy;
    }
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      seen.set(v, out);
      v.forEach((x, i) => { out.push(walk(x, `${path}[${i}]`)); });
      return out;
    }
    const proto = Object.getPrototypeOf(v);
    if ((proto !== Object.prototype && proto !== null) || '$$' in v) {
      throw new Error(`sculpted worker: ${'$$' in v ? 'a WASM handle' : `a ${proto?.constructor?.name ?? 'class'} instance`} at ${path} cannot cross`);
    }
    const out: Record<string, unknown> = {};
    seen.set(v, out);
    for (const [k, x] of Object.entries(v)) out[k] = walk(x, `${path}.${k}`);
    return out;
  };
  return { value: walk(value, 'result') as T, transfer };
}

/** An error's message and stack, as one string. */
function errorText(err: unknown): string {
  if (err instanceof Error) return err.stack && err.stack.includes(err.message) ? err.stack : `${err.message}\n${err.stack ?? ''}`;
  return String(err);
}

/** An error as it crosses: its text and the keys it names. */
export function errorOnWire(err: unknown): SculptedErrorOnWire {
  return { error: errorText(err), keyIds: [...keyIdsOf(err)] };
}

/** The error a crossed one stands for: a `KeyNamedError` when it names keys, else a plain `Error`. */
export function errorFromWire(wire: SculptedErrorOnWire): Error {
  return wire.keyIds.length > 0 ? new KeyNamedError(wire.error, wire.keyIds) : new Error(wire.error);
}
