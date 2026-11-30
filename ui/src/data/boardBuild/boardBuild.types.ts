/**
 * boardBuild.types -- the JSON shape the board file's build reads and writes, and the refusal it throws.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type Json = Record<string, unknown>;

/** `object` without the named keys. */
export function without(object: Json, keys: readonly string[]): Json {
  return Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));
}

export const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A build refused: the request or the file it would make breaks a rule, named in the message; nothing is built. */
export class BoardBuildError extends Error {}
