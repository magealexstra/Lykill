/**
 * sculptedShell.workerJobs.ts -- what the sculpted build's worker holds and runs, as plain functions of a Manifold
 * module, so the worker entry (`sculptedShell.worker.ts`) is a thin shell over them and a node run can drive them
 * without a worker.
 *
 * Per half the worker holds: the socket template (the GLBs read once per asset set from their bytes: every socket file
 * its keys mount, whole, for the full case; and the variant's template on them), the half's stage cache, and the case
 * parts it last sent. Each job runs to its end; nothing here cancels or yields.
 *
 *   - `build`: the coarse shell (`buildSculptedCoarseShell`: the slab), live (the frame) or complete (the mounting),
 *     as the SCREEN's build: a part may be kept while what it reads stands within the screen's tolerance of what it
 *     was built for (`sculptedShell.build.ts`).
 *   - `export`: the export's solid (`sculptedExportSolid`: the real solid with the parts' bodies in their sleeves and the
 *     socket GLBs in their holes, and the tripwire and the baseplate's fit read of it) on a shell built from nothing for
 *     the stamp's inputs: the half's stage cache is emptied first, so the case an export writes reuses no stage stored
 *     before it, and no part is kept within the screen's tolerance.
 *   - `faceplate`: the faceplate test fit (`sculptedFaceplateSolid`: the plate stage's solid with the socket GLBs in their
 *     holes by the export's own join, and its tripwire) on a plate built from nothing for the job's inputs, on no stage
 *     cache, so the half's cache is kept for the screen's next build.
 * Each shell answered and each export's solid goes with its plan footprint (`sculptedShell.footprint.ts`), walked here
 * where the vertices are made, so the main thread walks none. A job whose template the worker does not hold answers
 * `null`.
 *
 * A part that did not change is not sent again. A build hands a kept part back as the very object of the build
 * before, so the worker knows a part by its object: each shell it answers with goes with its parts numbered as a set
 * (`SculptedPartsOnWire`), and a part that is the object of the set last sent crosses as `'kept'`, when the job says
 * the main thread holds that set.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { parseSocketGlb, type SocketCriticalPoints3D } from '../../shell/socketSolid';
import { socketFileKey } from './sculptedShell.composite';
import { createSculptedStageCache, type SculptedStageCache } from '../sculptedEdits/sculptedEdits.rebuild';
import { buildSculptedCoarseShell } from './sculptedShell.build';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import { sculptedExportChecks, sculptedExportSolid, sculptedFaceplateSolid } from './sculptedShell.exportSolid';
import { partsFootprint, solidFootprint } from './sculptedShell.footprint';
import {
  disposeSculptedSocketReading,
  disposeSculptedSocketTemplate,
  sculptedSocketReading,
  sculptedSocketTemplateForVariant,
  type SculptedSocketReading,
  type SculptedSocketTemplate,
} from './sculptedShell.template';
import {
  decodeSculptedSockets,
  type SculptedGlb,
  type SculptedJobEnvelope,
  type SculptedJobResultsOnWire,
  type SculptedPartOnWire,
  type SculptedShellOnWire,
  type SculptedSide,
  type SculptedTemplateGlbs,
  type SculptedTemplateMade,
  type SculptedTemplateSpec,
  type SculptedWireBuildInput,
} from './sculptedShell.workerProtocol';
import type { SculptedCaseParts, SculptedCoarseShell, SculptedCoarseShellInput } from './sculptedShell.buildTypes';

interface WorkerHalf {
  /** The GLBs of one asset set, read (`sculptedSocketReading`); it owns the whole socket bodies. */
  basis: { assetKey: string; reading: SculptedSocketReading } | null;
  /** The variant's template on it. */
  made: { key: string; template: SculptedSocketTemplate } | null;
  cache: SculptedStageCache;
  /** The case parts of the last shell this half answered with, the objects themselves, and the set's number. */
  sent: { id: number; parts: SculptedCaseParts } | null;
}

export interface SculptedWorkerState {
  mf: ManifoldToplevel;
  halves: Record<SculptedSide, WorkerHalf>;
}

const emptyHalf = (): WorkerHalf => ({ basis: null, made: null, cache: createSculptedStageCache(), sent: null });

export function createSculptedWorkerState(mf: ManifoldToplevel): SculptedWorkerState {
  return { mf, halves: { left: emptyHalf(), right: emptyHalf() } };
}

/** Makes the half's template from `spec` (the GLB read again only when the asset set changed; then `glbs` must be
 * given). Throws when it cannot; the half then holds none. */
export function setSculptedTemplate(
  state: SculptedWorkerState,
  side: SculptedSide,
  spec: SculptedTemplateSpec,
  glbs: SculptedTemplateGlbs | null,
): SculptedTemplateMade {
  const { mf } = state;
  const half = state.halves[side];
  if (!half.basis || half.basis.assetKey !== spec.assetKey) {
    disposeSculptedSocketTemplate(half.made?.template);
    disposeSculptedSocketReading(half.basis?.reading);
    half.made = null;
    half.basis = null;
    if (!glbs) throw new Error(`sculpted worker (${side}): the asset set ${spec.assetKey} was not sent`);
    const parse = (glb: SculptedGlb) => parseSocketGlb(glb.buffer, mf, spec.socketDepthMm, glb.url);
    const bodies = new Map<string, ReturnType<typeof parse>>();
    try {
      for (const glb of glbs.bodies) bodies.set(socketFileKey(glb.url), parse(glb));
    } catch (err) {
      bodies.forEach((b) => b.manifold.delete());
      throw err;
    }
    half.basis = { assetKey: spec.assetKey, reading: sculptedSocketReading(side, bodies) };
  }
  if (!half.made || half.made.key !== spec.key) {
    const old = half.made;
    half.made = null;
    disposeSculptedSocketTemplate(old?.template);
    const template = sculptedSocketTemplateForVariant(half.basis.reading, spec.switchType, {
      socketVariant: spec.socketVariant, ledOrientation: spec.ledOrientation,
    });
    half.made = { key: spec.key, template };
  }
  return { key: spec.key };
}

/**
 * What the main thread draws and hands on of a coarse shell, as it crosses: each part its arrays, or `'kept'` when it
 * is the object of the set this half last sent and `partsHeld` says the main thread holds that set. The shell's parts
 * become the set last sent.
 */
function onWire(half: WorkerHalf, partsHeld: number | null, shell: SculptedCoarseShell): SculptedShellOnWire {
  const { side, complete, walls, bosses, baseplate, parts, mounts, partsWalls, height, keyWell, holeFrames, perimeter, log } = shell;
  const held = half.sent !== null && half.sent.id === partsHeld ? half.sent.parts : null;
  const part = (now: ShellMeshArrays, before: ShellMeshArrays | null | undefined): SculptedPartOnWire => (now === before ? 'kept' : now);
  const id = (half.sent?.id ?? 0) + 1;
  half.sent = { id, parts };
  return {
    side, complete, walls, bosses, mounts, partsWalls, height, keyWell, holeFrames, perimeter, log,
    footprint: partsFootprint(parts),
    // The baseplate less its mesh, which is the baseplate part and crosses there.
    baseplate: baseplate && { feet: baseplate.feet, centre: baseplate.centre, floorZ: baseplate.floorZ, issues: baseplate.issues, ms: baseplate.ms, log: baseplate.log },
    parts: {
      id,
      plate: part(parts.plate, held?.plate),
      walls: parts.walls ? part(parts.walls, held?.walls) : null,
      bosses: parts.bosses.map((boss, i) => part(boss, held?.bosses[i])),
      baseplate: parts.baseplate ? part(parts.baseplate, held?.baseplate) : null,
    },
  };
}

/** Runs one job to its end. Throws on a build's own failure. */
export function runSculptedJob(state: SculptedWorkerState, envelope: SculptedJobEnvelope): SculptedJobResultsOnWire[keyof SculptedJobResultsOnWire] | null {
  const { mf } = state;
  const { side, templateKey, partsHeld, job } = envelope;
  const half = state.halves[side];
  const socket = half.made && half.made.key === templateKey ? half.made.template : null;
  if (!socket) return null;
  const inputOf = (w: SculptedWireBuildInput, sockets: SocketCriticalPoints3D[]): SculptedCoarseShellInput => ({
    mf, socket, sockets, flange: w.flange, baseplate: w.baseplate, side, switchType: w.switchType, edits: w.edits, cache: half.cache,
    mounts: w.mounts, heightRead: w.heightRead, holes: w.holes,
  });

  switch (job.kind) {
    case 'build':
      return onWire(half, partsHeld, buildSculptedCoarseShell({
        ...inputOf(job.input, decodeSculptedSockets(job.input.sockets)), live: job.live, dragging: job.dragging, stopAfter: job.stopAfter ?? undefined, screen: true,
      }));
    case 'export': {
      const coarseInput = inputOf(job.input, decodeSculptedSockets(job.input.sockets));
      half.cache.clear();
      const coarse = buildSculptedCoarseShell(coarseInput);
      // Walls that could not be built leave the plate alone: the export fails, named.
      if (coarse.walls?.built === false) throw new Error(`the walls were not built: ${coarse.walls.issues.join('; ')}`);
      const { mesh, tripwire, baseplateVerdict } = sculptedExportSolid({ coarseInput, coarse });
      const checks = sculptedExportChecks({ coarseInput, coarse, mesh, keycapProfile: job.input.keycapProfile });
      return { shell: onWire(half, partsHeld, coarse), mesh, footprint: solidFootprint(mesh), tripwire, baseplateVerdict, checks };
    }
    case 'faceplate':
      return sculptedFaceplateSolid(inputOf(job.input, decodeSculptedSockets(job.input.sockets)));
  }
}
