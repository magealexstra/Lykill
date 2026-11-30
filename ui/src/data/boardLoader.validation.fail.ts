/**
 * boardLoader.validation.fail -- what the board file's checks throw and test with: the error a failed check raises
 * (`BoardValidationError`), `fail` to raise it, and `isRecord`, the plain-object test. The checks of
 * `boardLoader.validation.ts` and `boardLoader.validation.parts.ts` share them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/**
 * Thrown when a lykill-board.json file fails a load-time check. Carries the offending board id, the file/source it
 * was loaded from, and the specific field and value that failed, so a caller can log a loud, actionable error
 * instead of storing a malformed board.
 */
export class BoardValidationError extends Error {
  constructor(
    public readonly boardId: string,
    public readonly source: string,
    public readonly field: string,
    detail: string,
  ) {
    super(`Board "${boardId}" (${source}) failed validation: ${field} ${detail}`);
    this.name = 'BoardValidationError';
  }
}

/** Throws a `BoardValidationError` for `field` of the board `boardId` loaded from `source`. */
export function fail(boardId: string, source: string, field: string, detail: string): never {
  throw new BoardValidationError(boardId, source, field, detail);
}

/** Whether `v` is a plain object (not null, not a list). */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
