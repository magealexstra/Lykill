/**
 * EditNudgeSection.axes -- the edit card's six axes and their tones, read by the nudge steppers and the part's chart.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Tone } from '@/components/common/toneSteps';

/** The three axes of a grid: X, Y, Z (index 0, 1, 2) and the turns about them, Pitch, Roll, Yaw. */
export const LINEAR_AXES: ReadonlyArray<{ name: string; tone: Tone; index: 0 | 1 | 2 }> = [
  { name: 'X', tone: 'coral', index: 0 }, { name: 'Y', tone: 'sage', index: 1 }, { name: 'Z', tone: 'cobalt', index: 2 },
];
export const ANGULAR_AXES: ReadonlyArray<{ name: string; tone: Tone; index: 0 | 1 | 2 }> = [
  { name: 'Pitch', tone: 'coral', index: 0 }, { name: 'Roll', tone: 'sage', index: 1 }, { name: 'Yaw', tone: 'cobalt', index: 2 },
];

/** The chart's six columns' tones, X, Y, Z, Pitch, Roll, Yaw. */
export const AXIS_TONES: readonly Tone[] = [...LINEAR_AXES, ...ANGULAR_AXES].map((axis) => axis.tone);
