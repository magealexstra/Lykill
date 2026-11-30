/**
 * boardWellPose.trace.ts -- the stage record's writes: each key's pose after each named stage
 * (`POSE_STAGES`, `types/keyboardTypes.poseStages.ts`), written by the pose as it runs: a finger key's stages are its
 * own composition with the parts not yet reached left out (`composeFingerPose`), the thumb's are the moves its seat and
 * its push lay (`seatThumbClusterOnWell`, `pushThumbClusterAlong`; in plan `clearThumbClusterInPlan`), so no stage is a
 * second computation of a key's pose.
 *
 * A stage that leaves a key where it was writes nothing for it, so the record stays one small object per stage that
 * moved the key. Every helper here returns a new record (a node's record is shared by the spreads that carry it).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { POSE_STAGES, type PoseStageName, type PoseStageReading, type PoseStageRecord, type WellPose } from '../../../types/keyboardTypes.poseStages';

/** A pose moved by less than this in every number (mm, radians) is the same pose. */
const SAME_POSE_EPS = 1e-9;

type Posed = { position: readonly [number, number, number]; rotation: readonly [number, number, number] };

const copyPose = (p: Posed): WellPose => ({ position: [...p.position], rotation: [...p.rotation] });

/** Are two poses the same to `SAME_POSE_EPS`? */
function samePose(a: Posed, b: Posed): boolean {
  for (let i = 0; i < 3; i++) {
    if (Math.abs(a.position[i] - b.position[i]) > SAME_POSE_EPS) return false;
    if (Math.abs(a.rotation[i] - b.rotation[i]) > SAME_POSE_EPS) return false;
  }
  return true;
}

/**
 * Write `stage` into `record` (in place: a record the pose is still building) when `after` differs from `before`;
 * returns `after`, so a chain of stages reads in order.
 */
export function writeStage(
  record: PoseStageRecord, stage: PoseStageName, before: Posed, after: Posed, reading?: PoseStageReading,
): Posed {
  if (!samePose(before, after)) record[stage] = { pose: copyPose(after), ...(reading ? { reading } : {}) };
  return after;
}

/** The record with `stage` written (a new record), when `after` differs from `before`; the same record otherwise. */
export function withStage(
  record: PoseStageRecord | undefined, stage: PoseStageName, before: Posed, after: Posed, reading?: PoseStageReading,
): PoseStageRecord | undefined {
  if (samePose(before, after)) return record;
  return { ...record, [stage]: { pose: copyPose(after), ...(reading ? { reading } : {}) } };
}

/** The record with `reading` on `stage`'s entry (a new record); an entry is written at `pose` when the stage moved
 * nothing, so a reading is never lost. */
export function withReading(
  record: PoseStageRecord | undefined, stage: PoseStageName, reading: PoseStageReading, pose: Posed,
): PoseStageRecord {
  const entry = record?.[stage];
  return { ...record, [stage]: { pose: entry ? entry.pose : copyPose(pose), reading: { ...entry?.reading, ...reading } } };
}

/** A node with `stage` written from its pose before the stage (`before`) to its own; the node itself when unchanged. */
export function stageNode<T extends Posed & { poseTrace?: PoseStageRecord }>(
  node: T, stage: PoseStageName, before: Posed, reading?: PoseStageReading,
): T {
  const poseTrace = withStage(node.poseTrace, stage, before, node, reading);
  return poseTrace === node.poseTrace ? node : { ...node, poseTrace };
}

/** Every entry's pose mapped by `f`, in stage order (a new record). */
function mapStagePoses(record: PoseStageRecord, f: (pose: WellPose) => WellPose): PoseStageRecord {
  const out: PoseStageRecord = {};
  for (const stage of POSE_STAGES) {
    const entry = record[stage];
    if (entry) out[stage] = { ...entry, pose: f(entry.pose) };
  }
  return out;
}

/** A left-hand record reflected through the board's YZ plane (a right hand's, as `evaluateWellPose` mirrors a pose). */
export const reflectStages = (record: PoseStageRecord): PoseStageRecord => mapStagePoses(record, (p) => ({
  position: [-p.position[0], p.position[1], p.position[2]],
  rotation: [p.rotation[0], -p.rotation[1], -p.rotation[2]],
}));

/** The record turned about each key's own normal by `turnRad` (a 180 degree turn the pose does not read). */
export const turnStages = (record: PoseStageRecord, turnRad: number): PoseStageRecord => mapStagePoses(record, (p) => ({
  position: p.position,
  rotation: [p.rotation[0], p.rotation[1], p.rotation[2] + turnRad],
}));

/** The record lifted by the sculpted board height, as the shown nodes are (`KeyboardCanvas.keyNodes.ts`). */
export const liftStages = (record: PoseStageRecord, liftMm: number): PoseStageRecord => mapStagePoses(record, (p) => ({
  position: [p.position[0], p.position[1], p.position[2] + liftMm],
  rotation: p.rotation,
}));

/** A stored pose's record (a Prebuilt board): the file's pose, the `anchor` stage alone. */
export const storedPoseStages = (node: Posed): PoseStageRecord => ({ anchor: { pose: copyPose(node) } });

/**
 * A walk that ran out of its search with the key still short, as the check reads it (0.1 mm), placed at the last value
 * it tried: the row walk's chord (`rowChord`), the column walk's pitch (`columnWalk`), or one of Edge Meet's searches
 * (`EdgeMeetLimit`, on the `extendedTurn` stage).
 */
export type PoseLimit = 'rowChord' | 'columnWalk' | 'turn' | 'slide' | 'edgeSlide' | 'walk';

/** The walks that ran out for this key (`PoseLimit`), from its stage record; none: empty. */
export function poseLimitsOf(record: PoseStageRecord | undefined): PoseLimit[] {
  const limits: PoseLimit[] = [];
  if (record?.rowChord?.reading?.atLimit === true) limits.push('rowChord');
  if (record?.columnWalk?.reading?.atLimit === true) limits.push('columnWalk');
  const edge = record?.extendedTurn?.reading?.limit;
  if (edge === 'turn' || edge === 'slide' || edge === 'edgeSlide' || edge === 'walk') limits.push(edge);
  return limits;
}
