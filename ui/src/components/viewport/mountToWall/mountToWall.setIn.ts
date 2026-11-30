/**
 * mountToWall.setIn.ts -- A HALF'S WALL PARTS JOINED TO ITS CASE, in two steps at two places. The walls carry each
 * part's opening and sleeve from the Hardware stage on (`mountToWall.sleeve.ts`: `sleevedWallsOf` welled,
 * `flatWallsWithSleeves` flat), and each part comes with its report's sleeve. In Manifold:
 *   (a) THE ARMS, LIVE, right after the sleeves and before the bosses, both engines (`wallsWithArms`): from each declared
 *       root a block to the shell (`mountToWall.arms.ts`), read on the sleeved walls and unioned into them, so the walls
 *       on the screen carry them and the export reads them there. A root that meets no wall within its reach is named
 *       in the part's lines and not built. Every loop an arm closes with a boss and the wall is filled
 *       (`mountToWall.fill.ts`) where the bosses join the walls: a flat case's at its hardware step, on the walls
 *       (`wallsWithArmLoopsFilled`); a welled case's in its real solid, where its bosses are fused
 *       (`sculptedShell.realSolid.ts`, reading the walls' arms as data, `WallArms`).
 *   (b) THE BODY, ONLY AT EXPORT AND IN THE CHECK (`withPartBodies`): each mount's mesh posed at its seat and moved in to
 *       its sleeve's stop, its end face at the wall's nearest point over the opening, unioned into the bore it overlaps
 *       by the sleeve's inset, straight from its data: no three.js geometry between, so no converter resamples it. The
 *       part node draws it on the screen.
 * Only a part the live check said can be cut and whose sleeve the walls carry is set in (`MountToWallReport.canCut`,
 * `.sleeve`, `setInPartsOf`). A mount SET INTO its wall (`WallFace.embedMm`) has no sleeve and needs none: its seat
 * already stands its face in the wall, so its arms are read and its body unioned at its seat (no stop), merged with the
 * wall and cutting nothing.
 *
 * Pure: no store, no React. It deletes every Manifold handle it makes except the solids it returns.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import { arraysOfSolid, solidFromArrays } from '../manifold';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import { isEmbeddedFace } from '@/data/wallParts';
import { buildFramePoseOf } from './mountToWall.seat';
import { armBlock, armReach, armsOf, poseArm, type PosedArm } from './mountToWall.arms';
import { fillArmLoops } from './mountToWall.fill';
import { wallTrianglesNear } from './mountToWall.rays';
import { MOUNT_REACH_MM, type MountArms, type MountSleeve, type MountToWallInput, type MountToWallReport, type SeatBoxMm, type SeatedBand, type MountArmRoot } from './mountToWall.types';

/** One part as it is set in: the instance's id, the bar's name for it, its seat over its floor datum, its seat box, its
 * band, its arm roots and the margin its arms' blocks keep inside the case's outer face, its mount's mesh (the seated
 * frame's, in the half's own frame), the sleeve its walls carry for it (`null`: the walls carry none, and the part
 * is not set in, unless it is embedded) and whether it is SET INTO its wall (`embedded`: no sleeve, joined at its seat). */
export interface SetInPart {
  id: string;
  name: string;
  seat: LykillPartPlanSeat;
  datumZ: number;
  box: SeatBoxMm;
  band: SeatedBand;
  arms: readonly MountArmRoot[];
  blockOuterMarginMm: number;
  mesh: { vertProperties: Float32Array; triVerts: Uint32Array };
  sleeve: MountSleeve | null;
  embedded: boolean;
}

/** The parts of `parts` the live check said can be cut (`reports`, by id), each with what its setting in reads. */
export function setInPartsOf(
  parts: readonly Pick<MountToWallInput, 'id' | 'partName' | 'label' | 'box' | 'band' | 'arms' | 'mesh' | 'wallFit' | 'face'>[],
  reports: readonly (MountToWallReport | undefined)[],
): SetInPart[] {
  return parts.flatMap((part): SetInPart[] => {
    const report = reports.find((r) => r?.id === part.id);
    if (!report?.canCut || !report.seat || !part.band || !part.mesh) return [];
    return [{
      id: part.id, name: part.partName, seat: report.seat, datumZ: report.datumZ, box: part.box, band: part.band, arms: part.arms,
      blockOuterMarginMm: part.wallFit.blockOuterMargin, mesh: part.mesh, sleeve: report.sleeve, embedded: isEmbeddedFace(part.face),
    }];
  });
}

/** Whether `part` is joined to its walls: it stands in a sleeve its walls carry, or it is set into its wall. */
export const isJoined = (part: Pick<SetInPart, 'sleeve' | 'embedded'>): boolean => part.sleeve !== null || part.embedded;

/** Where the arms are read: the build frame the half's own reflected in x (`mirrored`, the sculpted engine's right
 * half), and whether the plate is in the case's solid (`plateInCase`, a welled case: a down-looking face is the case's,
 * an arm reaches it). */
export interface ArmFrame {
  mirrored: boolean;
  plateInCase: boolean;
}

/** A closed mesh, flat xyz. */
interface ArmMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

/** A half's arms as its walls carry them, plain data: the sets the fill reads (`fillArmLoops`), each block as built and
 * named (its part and its root, the build frame), and each part's roots built and its lines, by the part's id. */
export interface WallArms {
  sets: MountArms[];
  blocks: { name: string; mesh: ArmMesh }[];
  byPart: { id: string; built: string[]; log: string[] }[];
}

/** No arm on the walls. */
const NO_ARMS: WallArms = { sets: [], blocks: [], byPart: [] };

/** The pose of a part stopped `stopMm` in from its seat along its axis (the seated +z), in the build frame. */
const stoppedPoseOf = (p: SetInPart, stopMm: number, mirrored: boolean): THREE.Matrix4 =>
  buildFramePoseOf(p.seat, p.box, p.datumZ, mirrored).multiply(new THREE.Matrix4().makeTranslation(0, 0, stopMm));

/** The pose of each of `parts` in the build frame at its sleeve's stop; a part set into its wall, at its seat. */
const posesOf = (parts: readonly SetInPart[], mirrored: boolean): THREE.Matrix4[] => parts.map((p) => {
  if (p.embedded) return stoppedPoseOf(p, 0, mirrored);
  if (!p.sleeve) throw new Error(`set in: ${p.name} has no sleeve to stand in`);
  return stoppedPoseOf(p, p.sleeve.stopMm, mirrored);
});

/** (b): `solid` with each body of `parts` posed at its sleeve's stop (a part set into its wall, at its seat) and unioned
 * in from its data, a new handle the caller owns. For a case that already carries its sleeves and its arms: the flat
 * export's walls, the welled printed solid. */
export function withPartBodies(mf: ManifoldToplevel, solid: Manifold, parts: readonly SetInPart[], mirrored: boolean): Manifold {
  const poses = posesOf(parts, mirrored);
  const handles: Manifold[] = [];
  try {
    const bodies = parts.map((p, i) => {
      const body = solidFromArrays(mf, p.mesh);
      handles.push(body);
      const posed = body.transform(Array.from(poses[i].elements) as unknown as Mat4);
      handles.push(posed);
      return posed;
    });
    return mf.Manifold.union([solid, ...bodies]);
  } finally {
    handles.forEach((m) => m.delete());
  }
}

/** Each body of `parts` posed as `withPartBodies` poses it, as a closed mesh in the build frame. */
export function posedPartBodies(mf: ManifoldToplevel, parts: readonly SetInPart[], mirrored: boolean): ArmMesh[] {
  const poses = posesOf(parts, mirrored);
  return parts.map((p, i) => {
    const body = solidFromArrays(mf, p.mesh);
    const posed = body.transform(Array.from(poses[i].elements) as unknown as Mat4);
    try {
      return arraysOfSolid(posed);
    } finally {
      body.delete();
      posed.delete();
    }
  });
}

/**
 * THE ARMS' BLOCKS of `parts` (each with its sleeve), read on `cut` (the walls with their sleeves, the build frame): from
 * each declared root a block to the shell, posed at its part's sleeve's stop. New handles the caller owns, each named
 * (its part and its root); the sets the fill reads; each part's roots built and its lines. Joins nothing.
 */
function armBlocksOn(
  mf: ManifoldToplevel, cut: Manifold, parts: readonly SetInPart[], frame: ArmFrame,
): { blocks: Manifold[]; blockNames: string[]; sets: MountArms[]; byPart: WallArms['byPart'] } {
  const poses = posesOf(parts, frame.mirrored);
  const blocks: Manifold[] = [];
  const blockNames: string[] = [];
  const sets: MountArms[] = [];
  const byPart = parts.map((p) => ({ id: p.id, built: [] as string[], log: [] as string[] }));
  try {
    parts.forEach((p, i) => {
      if (p.arms.length === 0) return;
      const pose = poses[i];
      const { box } = p;
      const centre = new THREE.Vector3((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2).applyMatrix4(pose);
      const radius = Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]) / 2 + MOUNT_REACH_MM + 5;
      const tris = wallTrianglesNear(cut, centre, radius);
      const built: PosedArm[] = [];
      const { log } = byPart[i];
      for (const root of p.arms) {
        const arm = poseArm(root, pose);
        const r = armReach(tris, arm, frame.plateInCase, p.blockOuterMarginMm);
        if (!r.reached) { log.push(`mount: ${p.name} arm ${root.name}: ${r.why}: not built`); continue; }
        blocks.push(armBlock(mf, arm, r.blockMm));
        blockNames.push(`${p.name} arm ${root.name}`);
        built.push(arm);
        byPart[i].built.push(root.name);
        log.push(`mount: ${p.name} arm ${root.name}: reaches a wall at ${r.centreMm.toFixed(2)} mm, its block ${r.blockMm.toFixed(2)} mm long (${Number.isFinite(r.marginMm) ? `${r.marginMm.toFixed(2)} mm inside the case's outer face` : 'no outer face along its ray'})`);
      }
      if (built.length) sets.push(armsOf(built, box, pose));
    });
    return { blocks, blockNames, sets, byPart };
  } catch (err) {
    blocks.forEach((m) => m.delete());
    throw err;
  }
}

/**
 * (a) LIVE: `walls` (a half's walls with their sleeves in, the build frame) with the arms of `parts` unioned in (see
 * the header): a new handle the caller owns, or `null` where no arm reaches a wall; the arms as data; a line per arm
 * and one for the whole.
 */
export function wallsWithArms(
  mf: ManifoldToplevel, walls: Manifold, parts: readonly SetInPart[], frame: ArmFrame,
): { solid: Manifold | null; arms: WallArms; log: string[] } {
  const withArms = parts.filter((p) => isJoined(p) && p.arms.length > 0);
  if (withArms.length === 0) return { solid: null, arms: NO_ARMS, log: [] };
  const t0 = performance.now();
  const read = armBlocksOn(mf, walls, withArms, frame);
  try {
    const blocks = read.blocks.map((block, i) => {
      return { name: read.blockNames[i], mesh: arraysOfSolid(block) };
    });
    const arms: WallArms = { sets: read.sets, blocks, byPart: read.byPart };
    const log = read.byPart.flatMap((p) => p.log);
    if (read.blocks.length === 0) return { solid: null, arms, log };
    const solid = mf.Manifold.union([walls, ...read.blocks]);
    log.push(`mount: the arms: ${read.blocks.length} block${read.blocks.length === 1 ? '' : 's'} (${read.blockNames.join(', ')}) unioned into the sleeved walls, genus +${solid.genus() - walls.genus()}; ${(performance.now() - t0).toFixed(1)} ms`);
    return { solid, arms, log };
  } finally {
    read.blocks.forEach((m) => m.delete());
  }
}

/** `reports` with each part's roots built (`WallArms.byPart`, by id) as its `arms`. */
export function reportsWithArms(reports: readonly MountToWallReport[], arms: WallArms): MountToWallReport[] {
  return reports.map((r) => {
    const built = arms.byPart.find((p) => p.id === r.id)?.built;
    return built?.length ? { ...r, arms: built } : r;
  });
}

/**
 * THE FILL ON A FLAT HALF'S WALLS, at its hardware step: `walls` (the walls with their arms) with every loop an arm of
 * `sets` closes with a boss of `bosses` and the wall filled (`fillArmLoops`, read on the case with the bosses in
 * against `bare`, the same walls without the arms, with them); the fill joins the walls, the bosses join them after.
 * A new handle the caller owns, or `null` where no arm closes a loop; the fill's lines.
 */
export function wallsWithArmLoopsFilled(
  mf: ManifoldToplevel, walls: Manifold, bare: Manifold, bosses: Manifold, sets: readonly MountArms[],
): { solid: Manifold | null; log: string[] } {
  if (sets.length === 0) return { solid: null, log: [] };
  const handles: Manifold[] = [];
  const keep = (m: Manifold): Manifold => { handles.push(m); return m; };
  try {
    const armed = keep(mf.Manifold.union(walls, bosses));
    const before = keep(mf.Manifold.union(bare, bosses));
    const fill = fillArmLoops(mf, armed, before, sets);
    if (fill.solid) keep(fill.solid);
    if (!fill.fill) return { solid: null, log: fill.log };
    keep(fill.fill);
    return { solid: mf.Manifold.union(walls, fill.fill), log: fill.log };
  } finally {
    handles.forEach((m) => m.delete());
  }
}

/** The set-in's summary line: the parts, the arm blocks, whether the bodies joined, and the case's bodies, genus and
 * volume after (`out`) against before (`before`); `note` follows the numbers. */
export function setInSummary(parts: readonly SetInPart[], blocks: number, bodies: boolean, before: Manifold, out: Manifold, ms: number, note = ''): string {
  const had = before.decompose(), has = out.decompose();
  const line = `set in: ${parts.length} part${parts.length === 1 ? '' : 's'} (${parts.map((p) => p.name).join(', ')}), ${blocks} arm block${blocks === 1 ? '' : 's'}, ${bodies ? 'the bodies unioned in' : 'no body (the node draws it)'}: ${has.length} bod${has.length === 1 ? 'y' : 'ies'} (${had.length} before), genus +${out.genus() - before.genus()}, volume +${(out.getProperties().volume - before.getProperties().volume).toFixed(1)} mm3${note}; ${ms.toFixed(1)} ms`;
  had.forEach((m) => m.delete());
  has.forEach((m) => m.delete());
  return line;
}
