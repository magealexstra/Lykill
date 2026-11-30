/**
 * sculptedShell.checks.ts -- what the headless plate check (`scripts/plateCheck`) reads of a sculpted half's case: the
 * switch and cap each key holds (`capPartOf`) and the thin-wall sampler's boxes and run (`thicknessBoxOf`,
 * `checkThicknessIn`, `checkSculptedShellThickness`) and the socket nearest a point of it (`nearestSocketOf`). The app
 * runs them at the export only, on the export's one solid, in the half's worker (`sculptedExportChecks`,
 * `sculptedShell.exportSolid.ts`); the lines reach the collisions bar through the solid's failures (`solidFailuresOf`).
 * The plate check's run of them is handed to the bar by `publishShellChecks` (`sculptedShell.publish.ts`).
 *
 * What the placeholders bring to the sampler: the box it leaves alone round every socket is the largest placeholder's;
 * on the full case each socket's own, grown to its whole GLB's box (`socketExclusionBoxesOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { checkThickness, type CapPartOf, type ThicknessCheckResult } from '../../shell/shellChecks';
import type { SocketExclusionBox } from '../../shell/shellChecks/shellChecks.thickness';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { resolveKeyPart } from '../../keyModels/keyModels.keyPart';
import type { KeycapProfile } from '@/types/keyboardTypes';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import type { SculptedSocketTemplate } from './sculptedShell.template';
import { socketPlaceholderOf, type SocketPlaceholderBoard } from '../sculptedPlate/sculptedPlate.band';
import { socketExclusionBoxesOf, type SculptedCaseMode } from './sculptedShell.composite';

/** The switch and the cap each key holds (`resolveKeyPart` against the half's board and the board's cap profile); a rotary
 * key holds no cap, nor does a part set in the faceplate (a socket with its own band is not a key). What the plate
 * check's cap strike sweeps per key. */
export function capPartOf(board: SocketPlaceholderBoard, keycapProfile: string): CapPartOf {
  return (s) => {
    if (s.ownBand) return null;
    const part = resolveKeyPart(s, { switchType: board.switchType, socketVariant: board.socketVariant, keycapProfile: keycapProfile as KeycapProfile });
    return part.kind === 'switch' ? { switchType: part.switchType, keycapProfile: part.keycapProfile } : null;
  };
}

/** The socket nearest `point` (the sockets' frame) and its distance, mm; `null` with no socket. */
export function nearestSocketOf(
  sockets: readonly Pick<SocketCriticalPoints3D, 'keyId' | 'worldPosition'>[], point: readonly [number, number, number],
): { keyId: string; distanceMm: number } | null {
  let nearest: { keyId: string; distanceMm: number } | null = null;
  for (const s of sockets) {
    const distanceMm = Math.hypot(s.worldPosition.x - point[0], s.worldPosition.y - point[1], s.worldPosition.z - point[2]);
    if (nearest === null || distanceMm < nearest.distanceMm) nearest = { keyId: s.keyId, distanceMm };
  }
  return nearest;
}

/** What the thin-wall sampler leaves alone round each socket: the largest placeholder's box, and on a full case one box
 * per socket (`socketExclusionBoxesOf`), else `null`. */
export interface SculptedThicknessBox {
  halfExtentXMm: number;
  halfExtentYMm: number;
  depthMm: number;
  socketBoxes: SocketExclusionBox[] | null;
}

/** The box round each socket the thin-wall sampler leaves alone: the largest of the half's placeholders. */
function socketBoxOf(sockets: readonly SocketCriticalPoints3D[], socket: SculptedSocketTemplate): { halfExtentXMm: number; halfExtentYMm: number; depthMm: number } {
  const tpls = sockets.map((s) => socketPlaceholderOf(s, socket.board));
  return {
    halfExtentXMm: Math.max(0, ...tpls.map((t) => t.halfX)),
    halfExtentYMm: Math.max(0, ...tpls.map((t) => t.halfY)),
    depthMm: Math.max(0, ...tpls.map((t) => t.depth)),
  };
}

/** The thin-wall sampler's boxes for a case of `mode` (the half's own frame). */
export function thicknessBoxOf(sockets: readonly SocketCriticalPoints3D[], socket: SculptedSocketTemplate, mode: SculptedCaseMode): SculptedThicknessBox {
  return { ...socketBoxOf(sockets, socket), socketBoxes: mode === 'full' ? socketExclusionBoxesOf(sockets, socket.board, socket.bodies) : null };
}

/** The thin-wall sampler (both tiers) on a case with its boxes (`thicknessBoxOf`) and the solids the build cut from it
 * (`SculptedRealSolid.cuts`), the half's own frame. */
export function checkThicknessIn(
  mesh: ShellMeshArrays, sockets: SocketCriticalPoints3D[], box: SculptedThicknessBox, cuts: readonly ShellMeshArrays[],
): ThicknessCheckResult {
  return checkThickness(
    mesh.vertProperties, 3, mesh.triVerts, sockets, box.halfExtentXMm, box.halfExtentYMm, box.depthMm,
    { ...(box.socketBoxes ? { socketBoxes: box.socketBoxes } : {}), cuts },
  );
}

/** The thin-wall sampler (both tiers) on a slab, in the half's own frame. */
export function checkSculptedShellThickness(input: {
  mesh: ShellMeshArrays;
  sockets: SocketCriticalPoints3D[];
  socket: SculptedSocketTemplate;
  cuts: readonly ShellMeshArrays[];
}): ThicknessCheckResult {
  return checkThicknessIn(input.mesh, input.sockets, thicknessBoxOf(input.sockets, input.socket, 'slab'), input.cuts);
}
