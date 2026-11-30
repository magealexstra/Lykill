/**
 * keyNamedError.ts -- an engine's thrown error whose words name keys, carrying them in a field: `keyIds`, the ids of the
 * keys its message names. The bar's line for the failed stage reads them into its fields (`buildFailureLine`,
 * `wallsFailedLine`), so the line links and lights those keys instead of leaving them in the prose. It crosses the
 * sculpted build's worker as the message and the ids (`sculptedShell.workerProtocol.ts`) and is rebuilt on the main
 * thread.
 *
 * Pure: no store, no React. Strictly zero emojis. 100% strict TypeScript.
 */

/** An error that names keys: `keyIds` are the ids of the keys `message` names, each once. */
export class KeyNamedError extends Error {
  readonly keyIds: readonly string[];

  constructor(message: string, keyIds: readonly string[], options?: ErrorOptions) {
    super(message, options);
    this.name = 'KeyNamedError';
    this.keyIds = [...new Set(keyIds)];
  }
}

/** The keys `err` names: its `keyIds` when it is a `KeyNamedError`, else none. */
export const keyIdsOf = (err: unknown): readonly string[] => (err instanceof KeyNamedError ? err.keyIds : []);
