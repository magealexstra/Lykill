/**
 * sculptedShell.exportSolid.ts -- the export's one solid of a sculpted half: the case that prints, and the two readings
 * taken of it. Nothing of it runs while the user edits; the screen shows the case as its parts (`sculptedShell.hook.ts`).
 *
 * The solid (`sculptedExportSolid`) is made on a complete coarse shell built from nothing for the export's inputs:
 * the real solid (`SculptedCoarseShell.real`, `sculptedShell.realSolid.ts`: the fuse of the bosses, the arms and the
 * holes) with each part's body unioned into its sleeve (`real.printed`), then each key's whole socket GLB unioned into
 * its hole (`unionSocketBodies`). Nothing is cut from a GLB. Each notch fill's mode is the plate's own pick
 * (`perimeterNotches`, `sculptedPlate.map.ts`), so the pass rebuilds nothing.
 *
 * THE FACEPLATE TEST FIT (`sculptedFaceplateSolid`) is the same join on the plate stage alone: a shell built from nothing to
 * the plate (`stopAfter: 'plate'`, no stage cache), whose printed solid is the plate part (the plate less the Cutter's
 * plate holes, every placeholder subtracted), with each key's whole socket GLB unioned into its hole by
 * `sculptedExportSolid` itself. No walls, no mounting, no part's body: the plate with its sockets, finished.
 *
 * The readings: THE TRIPWIRE, the solid's body count and genus against the count the build expects (one body; one
 * handle per socket's own genus, the arms' and the bodies' loops, the flange's holes), the stray-handle detector; and
 * the baseplate's fit against the solid (`checkSculptedBaseplate`: the volume it shares with the walls). The export's job
 * adds the thin wall and the cap strikes (`sculptedExportChecks`), read on the same solid; the faceplate test fit runs
 * neither.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { solidFromArrays } from '../../manifold';
import { checkCapStrikes, checkTopology, type ExportShellChecks, type TopologyCheckResult } from '../../shell/shellChecks';
import { checkSculptedBaseplate, type SculptedBaseplateVerdict } from '../sculptedBaseplate';
import { buildSculptedCoarseShell } from './sculptedShell.build';
import { unionSocketBodies } from './sculptedShell.composite';
import { capPartOf, checkThicknessIn, nearestSocketOf, thicknessBoxOf } from './sculptedShell.checks';
import { mirrorMeshX, mirrorSocketX } from './sculptedShell.mirror';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import type { SculptedCoarseShell, SculptedCoarseShellInput } from './sculptedShell.buildTypes';

/** The export's solid (full, in the half's own frame) and what was read of it. */
export interface SculptedExportSolid {
  mesh: ShellMeshArrays;
  /** The tripwire: components and genus against the expected count. */
  tripwire: TopologyCheckResult;
  /** The baseplate's fit against the solid; `null` with the flange on. */
  baseplateVerdict: SculptedBaseplateVerdict | null;
}

/** The export's solid of `coarse`, a complete shell built from `coarseInput` (see the header). */
export function sculptedExportSolid(input: { coarseInput: SculptedCoarseShellInput; coarse: SculptedCoarseShell }): SculptedExportSolid {
  const { mf, socket, sockets } = input.coarseInput;
  const { coarse } = input;
  const printed = coarse.real.printed();
  const full = unionSocketBodies({ mf, mesh: printed.mesh, sockets, board: socket.board, bodies: socket.bodies, slabGenus: coarse.expectedGenus + printed.genusAdded });
  return { mesh: full.mesh, tripwire: tripwireOf(mf, full.mesh, full.expectedGenus), baseplateVerdict: baseplateFitOf(mf, coarse, full.mesh) };
}

/**
 * The thin wall and the cap strikes of the export's solid `mesh` (in the half's own frame, `sculptedExportSolid`'s):
 * the thin-wall sampler on the full case with a box left alone round each socket and the edges of every cut the build
 * made left alone (`SculptedRealSolid.cuts`), and every key's swept cap box against
 * the solid. The cap sweep reads the solid and the sockets in the build frame, a right half's reflected
 * (`sculptedShell.mirror.ts`), as the build holds them. `keycapProfile` is the board's default cap profile, which a key
 * naming none takes.
 */
export function sculptedExportChecks(input: { coarseInput: SculptedCoarseShellInput; coarse: SculptedCoarseShell; mesh: ShellMeshArrays; keycapProfile: string }): ExportShellChecks {
  const { coarseInput, coarse, mesh, keycapProfile } = input;
  const { mf, socket, sockets, side } = coarseInput;
  const thin = checkThicknessIn(mesh, sockets, thicknessBoxOf(sockets, socket, 'full'), coarse.real.cuts());
  const inBuildFrame = side === 'right' ? mirrorMeshX(mesh) : mesh;
  const solid = solidFromArrays(mf, inBuildFrame);
  try {
    const capStrike = checkCapStrikes(mf, solid, side === 'right' ? sockets.map(mirrorSocketX) : sockets, capPartOf(socket.board, keycapProfile));
    return { thin, thinNearest: thin.pass || !thin.fail.minAt ? null : nearestSocketOf(sockets, thin.fail.minAt), capStrike };
  } finally {
    solid.delete();
  }
}

/** The faceplate test fit of the half `coarseInput` builds (see the header): the plate with its sockets as one solid, in
 * the half's own frame, and its tripwire. Built on no stage cache, so the half's own cache is left as it stands. */
export function sculptedFaceplateSolid(coarseInput: SculptedCoarseShellInput): Pick<SculptedExportSolid, 'mesh' | 'tripwire'> {
  const plateInput: SculptedCoarseShellInput = { ...coarseInput, cache: null, live: false, screen: false, stopAfter: 'plate' };
  const { mesh, tripwire } = sculptedExportSolid({ coarseInput: plateInput, coarse: buildSculptedCoarseShell(plateInput) });
  return { mesh, tripwire };
}

/** `mesh`, the solid, as a Manifold: its components and genus against `expectedGenus`. */
function tripwireOf(mf: ManifoldToplevel, mesh: ShellMeshArrays, expectedGenus: number): TopologyCheckResult {
  const solid = solidFromArrays(mf, mesh);
  try {
    return checkTopology(mf, solid, expectedGenus);
  } finally {
    solid.delete();
  }
}

function baseplateFitOf(mf: ManifoldToplevel, coarse: SculptedCoarseShell, mesh: ShellMeshArrays): SculptedBaseplateVerdict | null {
  return coarse.baseplate && coarse.bosses ? checkSculptedBaseplate({ mf, baseplate: coarse.baseplate, shell: mesh }) : null;
}
