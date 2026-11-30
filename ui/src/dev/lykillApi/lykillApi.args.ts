/**
 * lykillApi.args -- the argument readers every command family shares: `done` (the settings answer), `jsonValueOf`,
 * `oneOf` and `numberIn`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CommandOutcome } from './lykillApi.types';
import { settingsNow } from './lykillApi.reads';

export const done = (): CommandOutcome => ({ ok: true, state: settingsNow() });

/** `args` past the field name joined and read as JSON; undefined when it is not JSON. */
export function jsonValueOf(args: string[]): unknown {
  const text = args.join(' ').trim();
  if (text === '') return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** The one argument, when it is one of `options`. */
export function oneOf<T extends string>(args: string[], options: readonly T[]): T | null {
  return args.length === 1 && (options as readonly string[]).includes(args[0]) ? (args[0] as T) : null;
}

/** The one argument as a number in [min, max]. */
export function numberIn(args: string[], min: number, max: number): number | null {
  if (args.length !== 1 || args[0].trim() === '') return null;
  const value = Number(args[0]);
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}
