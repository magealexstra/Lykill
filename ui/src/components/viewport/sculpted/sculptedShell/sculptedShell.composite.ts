/**
 * sculptedShell.composite.ts -- the sculpted case's two modes (a socket is PLATE and is never modified; the live viewport shows ONE SOLID BODY of sockets and webbing; the union of the whole GLBs happens at
 * Hardware and at export, never before), as the flat plate has them (`FlatPlateMode` 'slab' | 'full').
 *
 *   - THE SLAB, the live composite (`subtractSocketPlaceholders`): the case is built on its placeholders
 *     (`sculptedPlate.band.ts`), and at the end of the coarse build (`sculptedShell.build.ts`: after the walls and the
 *     mounting, so no later stage reaches a hole; the export adds nothing but the union) every placeholder is subtracted
 *     back out. The case is the webbing with a socket-shaped hole at each key, a clean box, and the key models draw each
 *     socket's whole GLB in it. Each hole is its placeholder's rectangle drawn in by `SOCKET_SEAM_INTERFERENCE_MM` on
 *     every side, and runs `HOLE_OVER_TOP_MM` past the placeholder's top and `HOLE_UNDER_BOTTOM_MM` past its bottom, so
 *     no cut face lies on a face of the case (a cut face on the plate's own top or bottom leaves stray handles and
 *     pieces); under the bottom the cutter cuts air only, stepped over any web or wall that stands there, and what it
 *     cuts to full depth beside the step is never narrower than twice `UNDER_OPEN_MM` (`subtractSocketPlaceholders`).
 *     A part set in the faceplate's hole has its corners rounded by the radius it declares (`bandOpeningOf`). Nothing
 *     of the loft or the web stands over a socket's top inside its footprint (the cover rule: `sculptedPlate.thumb.ts`
 *     `buildPlan`; read by `socketCoverOf`), so the cut over the top removes nothing and leaves no overhang, and no
 *     light shows between a socket and the webbing. The socket's band overlaps the webbing by the hole's seam rather
 *     than sharing its side faces with it (the flat plate's measured rule, `FLAT_PLATE_SOCKET_SEAM_INTERFERENCE_MM`:
 *     coincident seams leave stray handles in a union).
 *     The expected genus is one per socket (each hole runs through the plate into the open cavity).
 *   - FULL (`unionSocketBodies`), at export (which binds only the export's solid): the
 *     slab with the WHOLE GLB of each key's own socket unioned into its hole (a switch key: its variant's GLB for the
 *     half's side and LED; a rotary key: its rotary socket's GLB, `socketBandScanOf`), placed at the key's pose with its
 *     band's top on the socket's z 0 (the scan's `datumShiftMm`). Nothing is cut, deepened or keyed: the GLB goes in as
 *     loaded. The expected genus trades each hole's 1 for the GLB's own genus.
 *
 * The GLBs come into the half's template (`SculptedSocketTemplate.bodies`, one body per file however many keys mount it),
 * fetched on the main thread with the half's other assets (`sculptedShell.socketAsset.ts`) and parsed in the worker.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { copyArrays, solidFromArrays } from '../../manifold';
import { disposeAll } from '../../shell/outline2d';
import type { SocketExclusionBox } from '../../shell/shellChecks/shellChecks.thickness';
import { placeSocketSolid, toManifoldMat4, type SocketCriticalPoints3D, type SocketSolidBody } from '../../shell/socketSolid';
import { bandOpeningOf, socketBandFrameOf, socketBandScanOf, socketPlaceholderOf, type SocketPlaceholderBoard } from '../sculptedPlate/sculptedPlate.band';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import { KeyNamedError } from '../../validation/keyNamedError';

/** The sculpted case's two modes (see the header). */
export type SculptedCaseMode = 'slab' | 'full';

/** How far each hole is drawn inside its placeholder, mm, so the socket's band overlaps the webbing (the flat plate's
 * measured 0.02, `FLAT_PLATE_SOCKET_SEAM_INTERFERENCE_MM`). */
const SOCKET_SEAM_INTERFERENCE_MM = 0.02;

/** How far each hole's cutter runs past its placeholder's top, mm: just off the plate's top face (nothing stands over it
 * inside the footprint, so this cuts air). */
const HOLE_OVER_TOP_MM = 0.05;

/** How far each hole's cutter runs past its placeholder's bottom, mm: off the plate's bottom face. It cuts air only:
 * `subtractSocketPlaceholders` steps the cutter over whatever stands under the bottom. */
const HOLE_UNDER_BOTTOM_MM = 0.5;

/** The key a socket file goes by in a template's bodies: its path without the leading slash. */
export const socketFileKey = (path: string): string => path.replace(/^\//, '');

/** A socket whose part resolves no scanned band, so its file cannot be named: its key and the reason. */
export interface UnresolvedSocket { keyId: string; reason: string }

/** Every distinct socket file `sockets` mount (`socketBandScanOf`), as URL paths, sorted, and each socket whose part
 * resolves no band (`unresolved`): its file is not in the list, and the caller shows the socket in the bar. */
export function socketBodyPaths(sockets: readonly SocketCriticalPoints3D[], board: SocketPlaceholderBoard): { paths: string[]; unresolved: UnresolvedSocket[] } {
  const paths = new Set<string>();
  const unresolved: UnresolvedSocket[] = [];
  for (const s of sockets) {
    try {
      paths.add(`/${socketFileKey(socketBandScanOf(s, board).path)}`);
    } catch (e) {
      unresolved.push({ keyId: s.keyId, reason: e instanceof Error ? e.message : String(e) });
    }
  }
  return { paths: [...paths].sort(), unresolved };
}

// Checks the property count before the copy-out, so it stays out of `arraysOfSolid`.
const toArrays = (m: Manifold): ShellMeshArrays => {
  const mesh = m.getMesh();
  if (mesh.numProp !== 3) throw new Error(`sculpted case: the solid has ${mesh.numProp} properties per vertex, expected 3`);
  return copyArrays(mesh);
};

/** How far under a socket's bottom the reading of what stands beneath it starts, mm: clear of the bottom's own plane. */
const UNDER_PROBE_CLEAR_MM = 0.05;

/** How far the cutter's step runs past what it steps over, mm: in plan round its shadow, and under the under-run. */
const UNDER_STEP_PAST_MM = 0.05;

/** Half the narrowest part of a hole the cutter cuts to full depth beside its step, mm. That part's plan is opened by
 * this (shrunk, then grown back, mitred so a corner of 60 degrees or more comes back sharp), and the rest is stepped
 * over: every pocket or strip cut to full depth holds a circle twice this across. The opening runs on the band's
 * footprint, `SOCKET_SEAM_INTERFERENCE_MM` outside the cutter's walls, so inside them that is at least 0.18 mm: far
 * over the mesh's tolerance, so no near-touch of the step and a wall can seal a pinhole. What it floors in addition is
 * the band's own bottom, 0.02 mm thick, which the socket's GLB fills in the full case. */
const UNDER_OPEN_MM = 0.1;

/** Under this, mm3, nothing stands under a socket's bottom. */
const UNDER_VOLUME_MIN_MM3 = 1e-6;

/** The socket's own box in its own frame, its top at z 0, drawn in by `inset` on each side, from `zMax` down to `zMin`.
 * Caller owns it. */
function socketBox(mf: ManifoldToplevel, halfX: number, halfY: number, inset: number, zMin: number, zMax: number): Manifold {
  const cube = mf.Manifold.cube([2 * (halfX - inset), 2 * (halfY - inset), zMax - zMin], true);
  const box = cube.translate([0, 0, (zMax + zMin) / 2]);
  cube.delete();
  return box;
}

/**
 * The slab: `mesh` with every socket's placeholder subtracted (see the header). `mesh` and `sockets` in one frame (the
 * build frame). Throws, named, when the constructor refuses the case.
 *
 * The under-run cuts air only: where the web or a wall stands under a socket's bottom inside its footprint (a high
 * thumb key over a low matrix: the web goes down under its edge), the cutter stops there at the bottom, drawn
 * `SOCKET_SEAM_INTERFERENCE_MM` into the band as on the sides, so the socket's GLB fuses to what stands beneath it. An
 * under-run through it would leave a fin outside the hole's wall and a slot under the socket. The step covers that
 * thing's shadow in plan, grown `UNDER_STEP_PAST_MM` round, and whatever of the footprint the opening by `UNDER_OPEN_MM`
 * takes from the part cut to full depth: where the grown shadow nearly touches the hole's wall, the gap between them
 * would leave a pinhole through the band's 0.02 mm bottom or a sliver, and the opening floors it instead, at any angle
 * the shadow meets the wall. One reading for the half (the case against every socket's under-run); a half with nothing
 * under a socket takes the plain cutters.
 */
export function subtractSocketPlaceholders(
  mf: ManifoldToplevel, mesh: ShellMeshArrays, sockets: readonly SocketCriticalPoints3D[], board: SocketPlaceholderBoard,
): ShellMeshArrays {
  const handles: { delete: () => void }[] = [];
  const keep = <T extends { delete: () => void }>(m: T): T => { handles.push(m); return m; };
  try {
    const caseM = keep(solidFromArrays(mf, mesh));
    const tpls = sockets.map((s) => socketPlaceholderOf(s, board));
    const mats = sockets.map((s) => toManifoldMat4(s.worldMatrix));
    const seam = SOCKET_SEAM_INTERFERENCE_MM;
    // a part set in the faceplate cuts its opening rounded by the corner it declares, as the flat plate cuts it
    const local = sockets.map((s, k) => keep(s.ownBand?.cornerMm
      ? bandOpeningOf(mf, tpls[k].halfX, tpls[k].halfY, s.ownBand.cornerMm, seam, -tpls[k].depth - HOLE_UNDER_BOTTOM_MM, HOLE_OVER_TOP_MM, keep)
      : socketBox(mf, tpls[k].halfX, tpls[k].halfY, seam, -tpls[k].depth - HOLE_UNDER_BOTTOM_MM, HOLE_OVER_TOP_MM)));
    // what of the case stands in any socket's under-run, less every placeholder (a neighbour's band is not web)
    const runs = sockets.map((_, k) => keep(keep(socketBox(mf, tpls[k].halfX, tpls[k].halfY, seam,
      -tpls[k].depth - HOLE_UNDER_BOTTOM_MM, -tpls[k].depth - UNDER_PROBE_CLEAR_MM)).transform(mats[k])));
    const allRuns = keep(mf.Manifold.union(runs));
    const found = keep(caseM.intersect(allRuns));
    let under: Manifold | null = null;
    if (!found.isEmpty()) {
      const bands = sockets.map((_, k) => keep(keep(socketBox(mf, tpls[k].halfX, tpls[k].halfY, 0, -tpls[k].depth, 0)).transform(mats[k])));
      under = keep(mf.Manifold.difference([found, ...bands]));
      if (under.isEmpty()) under = null;
    }
    const cutters = sockets.map((s, k) => {
      let cutter = local[k];
      const mine = under ? keep(under.intersect(runs[k])) : null;
      if (mine && !mine.isEmpty() && mine.getProperties().volume > UNDER_VOLUME_MIN_MM3) {
        // its shadow in the socket's own frame, stepped over from under the under-run to the seam's depth in the band
        const inSocket = keep(mine.transform(toManifoldMat4(s.worldMatrix.clone().invert())));
        const shadow = keep(keep(inSocket.project()).offset(UNDER_STEP_PAST_MM, 'Round'));
        // the plan cut to full depth, opened on the band's footprint (seam outside the cutter's walls, so none of the
        // opened plan's edges lies on a wall); the step is the rest, reaching a seam past the band so the opened plan's
        // edges along the band's edge leave no hairline strip
        const band = keep(keep(cutter.project()).offset(seam, 'Miter'));
        const deep = keep(band.subtract(shadow));
        const opened = keep(keep(deep.offset(-UNDER_OPEN_MM, 'Miter')).offset(UNDER_OPEN_MM, 'Miter'));
        const stepPlan = keep(keep(band.offset(seam, 'Miter')).subtract(opened));
        const zMin = -tpls[k].depth - HOLE_UNDER_BOTTOM_MM - UNDER_STEP_PAST_MM;
        const step = keep(keep(stepPlan.extrude(-tpls[k].depth + seam - zMin)).translate([0, 0, zMin]));
        cutter = keep(cutter.subtract(step));
      }
      return keep(cutter.transform(mats[k]));
    });
    return toArrays(keep(mf.Manifold.difference([caseM, ...cutters])));
  } catch (err) {
    throw new Error(`sculpted case: the placeholders could not be subtracted: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
  } finally {
    disposeAll(...handles);
  }
}

/** How far over its socket's top the cover reading looks, mm. */
const COVER_REACH_MM = 40;

/**
 * The rule the composite stands on (the cover rule): nothing of the loft or the web rises
 * above a socket's top face inside its band footprint. The highest point of `mesh` (the case with its placeholders in)
 * over any socket's top plane inside that socket's footprint, in the socket's own frame, mm (0: none), and the socket.
 * The footprint is read `SOCKET_SEAM_INTERFERENCE_MM` in from its edge, where the loft meets the socket's top edge.
 */
export function socketCoverOf(
  mf: ManifoldToplevel, mesh: ShellMeshArrays, sockets: readonly SocketCriticalPoints3D[], board: SocketPlaceholderBoard,
): { maxMm: number; keyId: string | null } {
  const handles: Manifold[] = [];
  const keep = (m: Manifold): Manifold => { handles.push(m); return m; };
  try {
    const caseM = keep(solidFromArrays(mf, mesh));
    let maxMm = 0, keyId: string | null = null;
    for (const raw of sockets) {
      const s = socketBandFrameOf(raw, board);
      const tpl = socketPlaceholderOf(s, board);
      const hx = tpl.halfX - SOCKET_SEAM_INTERFERENCE_MM, hy = tpl.halfY - SOCKET_SEAM_INTERFERENCE_MM;
      const prism = keep(keep(keep(mf.Manifold.cube([2 * hx, 2 * hy, COVER_REACH_MM], true)).translate([0, 0, COVER_REACH_MM / 2]))
        .transform(toManifoldMat4(s.worldMatrix)));
      const over = keep(caseM.intersect(prism));
      if (over.isEmpty()) continue;
      const inv = s.worldMatrix.clone().invert().elements;
      const v = over.getMesh();
      let mm = 0;
      for (let i = 0; i < v.vertProperties.length; i += v.numProp) {
        const [x, y, z] = [v.vertProperties[i], v.vertProperties[i + 1], v.vertProperties[i + 2]];
        mm = Math.max(mm, inv[2] * x + inv[6] * y + inv[10] * z + inv[14]);
      }
      if (mm > maxMm) { maxMm = mm; keyId = s.keyId; }
    }
    return { maxMm, keyId };
  } finally {
    disposeAll(...handles);
  }
}

/** A socket's whole GLB as loaded and where it goes: the template's body for the file `s` mounts, its path, the band's
 * datum shift and the socket as the GLB is placed by (a part's own socket: its pose with the GLB's frame in it). Throws,
 * named, when the template holds no body for that file. */
function socketBodyOf(
  s: SocketCriticalPoints3D, board: SocketPlaceholderBoard, bodies: ReadonlyMap<string, SocketSolidBody>,
): { body: SocketSolidBody; path: string; shiftMm: number; placedBy: SocketCriticalPoints3D } {
  const { path, scan, fileMatrix } = socketBandScanOf(s, board);
  const body = bodies.get(socketFileKey(path));
  if (!body) throw new KeyNamedError(`sculpted case: socket ${s.keyId}'s GLB (${path}) was not loaded for the union`, [s.keyId]);
  const placedBy = fileMatrix ? { ...s, worldMatrix: s.worldMatrix.clone().multiply(new THREE.Matrix4().fromArray(fileMatrix)) } : s;
  return { body, path, shiftMm: scan.datumShiftMm, placedBy };
}

/** Each socket's whole GLB placed at its pose, its band's top on the socket's z 0 (the half's own frame). The caller
 * deletes them. */
function placeSocketBodies(
  sockets: readonly SocketCriticalPoints3D[], board: SocketPlaceholderBoard, bodies: ReadonlyMap<string, SocketSolidBody>,
): Manifold[] {
  const placed: Manifold[] = [];
  try {
    for (const s of sockets) {
      const { body, shiftMm, placedBy } = socketBodyOf(s, board, bodies);
      placed.push(placeSocketSolid(body, placedBy, shiftMm));
    }
    return placed;
  } catch (err) {
    disposeAll(...placed);
    throw err;
  }
}

/** The box of `body` as `placedBy` places it, in the frame of `s` (the GLB's own box where the two are one). */
function boxInSocketFrame(body: SocketSolidBody, placedBy: SocketCriticalPoints3D, s: SocketCriticalPoints3D): { min: number[]; max: number[] } {
  const bb = body.manifold.boundingBox();
  if (placedBy === s) return { min: [...bb.min], max: [...bb.max] };
  const m = s.worldMatrix.clone().invert().multiply(placedBy.worldMatrix);
  const box = new THREE.Box3();
  for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(m));
  return { min: box.min.toArray(), max: box.max.toArray() };
}

/** The box round each socket the thin-wall sampler leaves alone on a full case: its placeholder's, grown to its whole
 * GLB's box where the GLB stands above or hangs below the band (an encoder's socket, a Plum's legs). */
export function socketExclusionBoxesOf(
  sockets: readonly SocketCriticalPoints3D[], board: SocketPlaceholderBoard, bodies: ReadonlyMap<string, SocketSolidBody>,
): SocketExclusionBox[] {
  return sockets.map((s) => {
    const tpl = socketPlaceholderOf(s, board);
    const { body, shiftMm, placedBy } = socketBodyOf(s, board, bodies);
    const bb = boxInSocketFrame(body, placedBy, s);
    const half = (i: number): number => (placedBy === s ? (i === 0 ? body.halfExtentXMm : body.halfExtentYMm) : Math.max(Math.abs(bb.min[i]), Math.abs(bb.max[i])));
    return {
      halfExtentXMm: Math.max(tpl.halfX, half(0)),
      halfExtentYMm: Math.max(tpl.halfY, half(1)),
      zMinMm: Math.min(-tpl.depth, bb.min[2] + shiftMm),
      zMaxMm: Math.max(0, bb.max[2] + shiftMm),
    };
  });
}

export interface SculptedFullCase {
  mesh: ShellMeshArrays;
  /** The slab's genus with each socket's hole (1) traded for its GLB's own genus. */
  expectedGenus: number;
  /** One line per socket: its whole GLB unioned. */
  log: string[];
  ms: number;
}

/**
 * Full: the slab `mesh` with each socket's whole GLB unioned into its hole (see the header). Everything in the half's own
 * frame, where the key models draw the GLBs (a right half's own file, no reflection). `slabGenus` is the slab's expected
 * genus.
 */
export function unionSocketBodies(input: {
  mf: ManifoldToplevel;
  mesh: ShellMeshArrays;
  sockets: readonly SocketCriticalPoints3D[];
  board: SocketPlaceholderBoard;
  bodies: ReadonlyMap<string, SocketSolidBody>;
  slabGenus: number;
}): SculptedFullCase {
  const t0 = performance.now();
  const { mf, sockets, board, bodies } = input;
  const handles: Manifold[] = [];
  try {
    const caseM = solidFromArrays(mf, input.mesh);
    handles.push(caseM);
    const placed = placeSocketBodies(sockets, board, bodies);
    handles.push(...placed);
    const full = mf.Manifold.union([caseM, ...placed]);
    handles.push(full);
    const log: string[] = [];
    let genus = input.slabGenus;
    for (const s of sockets) {
      const { body, path } = socketBodyOf(s, board, bodies);
      genus += body.genus - 1;
      log.push(`socket ${s.keyId}: its whole GLB unioned, ${socketFileKey(path)} (genus ${body.genus})`);
    }
    return { mesh: toArrays(full), expectedGenus: genus, log, ms: performance.now() - t0 };
  } finally {
    disposeAll(...handles);
  }
}
