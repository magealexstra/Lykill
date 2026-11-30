/**
 * hardwareGauge.checks.ts -- the shared checks (`shell/shellChecks`) run on a built gauge before it
 * may be written: one component, closed and manifold at the expected genus, no
 * self-intersection, nothing of the gauge's own in any socket's switch envelope, and the thin-wall
 * FAIL tier.
 *
 * `runChecks` takes one switch standard and one socket box for a whole plate; a gauge can hold MX and
 * Choc sockets of different sizes together, so the checks are composed here: the aperture check runs
 * once per switch standard on its own sockets, and the thin-wall sampler's socket boxes are the
 * largest socket's, as deep as the deepest declared socket depth (a triangle inside any socket's box
 * is a socket face and is not sampled). The aperture check reads the gauge's own material, not the
 * socket models: five models reach into their standard's envelope by themselves
 * (`hardwareGauge.socketCell.ts`), which no gauge can change, and the whole solid read against each
 * model's own intrusion differs from it by float noise of a few 1e-3 mm3 (manifold's precision
 * scales with the solid's size).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import {
  checkAperture,
  checkIntersections,
  checkThickness,
  checkTopology,
  type ApertureCheckResult,
  type ShellVerdict,
} from '../shell/shellChecks';
import type { SocketCriticalPoints3D } from '../shell/socketSolid';
import { socketPoseAt } from './hardwareGauge.socketCell';
import type { GaugeCell, GaugeSocketBody } from './hardwareGauge.types';

function mergeAperture(results: ApertureCheckResult[]): ApertureCheckResult {
  return {
    pass: results.every((r) => r.pass),
    maxObstructionMm3: Math.max(0, ...results.map((r) => r.maxObstructionMm3)),
    issues: results.flatMap((r) => r.issues),
  };
}

/** Every check on the finished gauge, the thin-wall tier included. The aperture check reads
 * `ownMaterial` (every block and patch, before the socket bodies are seated and before the cuts,
 * which only remove material): what the gauge itself puts in a switch's way, at the shared
 * tolerance. */
export function runGaugeChecks(
  mf: ManifoldToplevel,
  solid: Manifold,
  ownMaterial: Manifold,
  cells: GaugeCell[],
  expectedGenus: number,
): ShellVerdict {
  const topology = checkTopology(mf, solid, expectedGenus);
  const poses: SocketCriticalPoints3D[] = [];
  const sockets: GaugeSocketBody[] = [];
  for (const cell of cells) {
    if (cell.feature.kind !== 'socket') continue;
    poses.push(socketPoseAt(cell.feature.socket, cell.feature.x, cell.feature.y));
    sockets.push(cell.feature.socket);
  }
  const standards = [...new Set(poses.map((p) => p.switchType))];
  const aperture = mergeAperture(standards.map((sw) =>
    checkAperture(mf, ownMaterial, poses.filter((p) => p.switchType === sw), sw)));
  const mesh = solid.getMesh();
  const intersect = checkIntersections(mesh.vertProperties, mesh.numProp, mesh.triVerts);
  const thickness = checkThickness(
    mesh.vertProperties,
    mesh.numProp,
    mesh.triVerts,
    poses,
    Math.max(0, ...sockets.map((s) => s.body.halfExtentXMm)),
    Math.max(0, ...sockets.map((s) => s.body.halfExtentYMm)),
    Math.max(0, ...sockets.map((s) => s.item.modelHeightMm)),
  );
  return {
    pass: topology.pass && aperture.pass && intersect.pass && thickness.pass,
    topology,
    aperture,
    intersect,
    thickness,
  };
}

/** Every failing check's messages, one line. */
export function describeGaugeVerdict(verdict: ShellVerdict): string {
  return [
    ...verdict.topology.issues,
    ...verdict.aperture.issues,
    ...verdict.intersect.issues,
    ...(verdict.thickness?.issues ?? []),
  ].map((i) => i.message).join('; ');
}
