/**
 * shellChecks.aperture.ts -- the switch envelope obstruction check, per socket.
 *
 * The envelope is the switch's own
 * physical clearance hull (flange footprint above the plate to the stem's rest height, cutout
 * footprint below the plate through the housing and solder pins) from
 * `switchGeometrySpecOf` --nothing about it is socket-specific; it is intersected with the
 * built solid at each socket's placed pose, and a positive intersection volume above
 * `OBSTRUCTION_TOLERANCE_MM3` means the solid encroaches on where the switch itself needs to sit or move.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import type { SwitchType } from '@/types/keyboardTypes';
import { toManifoldMat4 } from '../socketSolid/socketSolid.place';
import type { SocketCriticalPoints3D } from '../socketSolid/socketSolid.types';
import { switchFrameOf } from '../socketSolid/socketSolid.criticalPoints';
import type { ApertureCheckResult, ShellCheckIssue } from './shellChecks.types';

/** A socket counts as obstructed above this intersection volume: a numerical-noise floor, not a real
 * clearance budget. */
const OBSTRUCTION_TOLERANCE_MM3 = 1e-3;

/** Builds one socket's switch clearance envelope (the union of its above-plate flange/stem hull
 * and its below-plate cutout/housing hull) at the pose of the switch the socket holds (`switchFrameOf`). Caller owns
 * `.delete()`. */
function buildSwitchEnvelope(mf: ManifoldToplevel, socket: SocketCriticalPoints3D, switchType: SwitchType): Manifold {
  const spec = switchGeometrySpecOf(switchType);
  const fx = spec.flangeWidthXMm / 2, fy = spec.flangeLengthYMm / 2, up = spec.stemHeightAtRestAbovePlateMm;
  const cx = spec.cutoutWidthXMm / 2, cy = spec.cutoutLengthYMm / 2;
  const down = spec.housingBottomOffsetBelowPlateMm + spec.solderPinDepthBelowPcbMm;
  const box = (hx: number, hy: number, z0: number, z1: number): Vec3[] => [
    [-hx, -hy, z0], [hx, -hy, z0], [hx, hy, z0], [-hx, hy, z0],
    [-hx, -hy, z1], [hx, -hy, z1], [hx, hy, z1], [-hx, hy, z1],
  ];
  const above = mf.Manifold.hull(box(fx, fy, 0, up));
  const below = mf.Manifold.hull(box(cx, cy, -down, 0));
  const joined = mf.Manifold.union([above, below]);
  const envelope = joined.transform(toManifoldMat4(switchFrameOf(socket)));
  above.delete();
  below.delete();
  joined.delete();
  return envelope;
}

/**
 * Intersects the solid with every socket's switch envelope; a socket whose intersection volume
 * exceeds `toleranceMm3` fails. Builds and deletes each envelope itself -- caller passes only the
 * finished solid and the socket list.
 */
export function checkAperture(
  mf: ManifoldToplevel,
  solid: Manifold,
  sockets: SocketCriticalPoints3D[],
  switchType: SwitchType,
  toleranceMm3 = OBSTRUCTION_TOLERANCE_MM3
): ApertureCheckResult {
  let maxObstructionMm3 = 0;
  const failingSocketIds: string[] = [];
  for (const socket of sockets) {
    const envelope = buildSwitchEnvelope(mf, socket, switchType);
    const inter = mf.Manifold.intersection(solid, envelope);
    const volume = inter.getProperties().volume;
    inter.delete();
    envelope.delete();
    maxObstructionMm3 = Math.max(maxObstructionMm3, volume);
    if (volume > toleranceMm3) failingSocketIds.push(socket.keyId);
  }
  const issues: ShellCheckIssue[] = failingSocketIds.length
    ? [{
        message: `aperture obstruction on ${failingSocketIds.length} of ${sockets.length} sockets (max ${maxObstructionMm3.toExponential(2)} mm3, tolerance ${toleranceMm3.toExponential(2)} mm3)`,
      }]
    : [];
  return { pass: failingSocketIds.length === 0, maxObstructionMm3, issues };
}
