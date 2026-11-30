/**
 * poseReadout.trace.ts -- the stage record's lines, the one text's trace: the plate check's
 * `--trace` and the `[ POSE ]` entry's expander print these same lines (`poseTextOf(..., { trace })` for the entry).
 *
 * One line per stage that moved the key, in `POSE_STAGES` order: `trace`, the key, the stage, the key's pose after it
 * (x y z mm to 0.001, pitch roll yaw degrees to 0.01, the half's frame), then the stage's own reading by name. Reads
 * the record the pose wrote (`KeyNode.poseTrace`); never solves.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { POSE_STAGES, type PoseStageName, type PoseStageReading, type PoseStageRecord } from '@/types/keyboardTypes.poseStages';

export const RAD_TO_DEG = 180 / Math.PI;

/** The id cell's least width (the block's and the trace's). */
export const MIN_ID_WIDTH = 10;

/** `-0.000` never prints: a value that rounds to zero is zero. */
export function fixed(value: number, digits: number): string {
  const text = value.toFixed(digits);
  return Number(text) === 0 ? (0).toFixed(digits) : text;
}

export const cell = (text: string, width: number): string => text.padEnd(width);

export const num = (text: string, width: number): string => text.padStart(width);

const STAGE_WIDTH = Math.max(...POSE_STAGES.map((s) => s.length));

/** A reading's value: `<name> <value> <unit>` by its name's suffix (`Mm` mm to 0.001, `Deg` degrees to 0.01), a key id
 * or a mode as written, `-` for none, a set flag by its name alone. */
function readingText(reading: PoseStageReading | undefined): string {
  if (!reading) return '';
  return Object.entries(reading).flatMap(([name, value]) => {
    if (value === false) return [];
    if (value === true) return [name];
    const unit = /Mm$/.test(name) ? 'mm' : /Deg$/.test(name) ? 'deg' : '';
    const label = name.replace(/(Mm|Deg|KeyId)$/, '');
    if (typeof value === 'number') return [`${label} ${fixed(value, unit === 'deg' ? 2 : 3)}${unit ? ` ${unit}` : ''}`];
    return [`${label} ${value ?? '-'}`];
  }).join(', ');
}

/** The trace's column line, the id cell `idWidth` wide. */
export function poseTraceColumns(idWidth: number = MIN_ID_WIDTH): string {
  return [
    'trace', cell('id', idWidth), cell('stage', STAGE_WIDTH),
    num('x', 9), num('y', 9), num('z', 9), num('pitch', 8), num('roll', 8), num('yaw', 8),
  ].join(' ') + ' reading';
}

/**
 * One key's stage lines (`stages`: which to print, every stage by default), the id cell `idWidth` wide. A key with no
 * record, or one no stage moved, has none.
 */
export function poseTraceLines(
  keyId: string, record: PoseStageRecord | undefined, idWidth: number = MIN_ID_WIDTH,
  stages: ReadonlyArray<PoseStageName> = POSE_STAGES,
): string[] {
  if (!record) return [];
  return stages.flatMap((stage) => {
    const entry = record[stage];
    if (!entry) return [];
    const { position: p, rotation: r } = entry.pose;
    const parts = [
      'trace', cell(keyId, idWidth), cell(stage, STAGE_WIDTH),
      num(fixed(p[0], 3), 9), num(fixed(p[1], 3), 9), num(fixed(p[2], 3), 9),
      num(fixed(r[0] * RAD_TO_DEG, 2), 8), num(fixed(r[1] * RAD_TO_DEG, 2), 8), num(fixed(r[2] * RAD_TO_DEG, 2), 8),
    ];
    return [`${parts.join(' ')} ${readingText(entry.reading)}`.trimEnd()];
  });
}
