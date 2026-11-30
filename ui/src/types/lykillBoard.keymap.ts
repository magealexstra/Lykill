// lykillBoard.keymap.ts
// The board file's keymap rule (`LykillBoard.keymap`, a saved project's `keymapEditsByBoard` entries): one shape check
// the loader, the board write server and the project open all read, so they cannot disagree. A leaf module (one
// check, no imports), as `lykillBoard.cautions.ts` is.

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * The first problem of a keymap, as the field (under `at`) and what is wrong with it; null where it passes. A keymap is
 * `sourceFormat` (a non-empty text), `layers` (exactly ONE layer: a `name` and a `bindings` record of switch id to
 * binding text), and, when set, `language`, `arrangement` (only with a `language`) and `handAssigned` (a list of switch
 * ids). Any other field is refused.
 */
export function keymapProblem(keymap: unknown, at = 'keymap'): { field: string; detail: string } | null {
  if (!isObject(keymap)) return { field: at, detail: 'must be an object' };
  const extra = Object.keys(keymap).find((k) => !['sourceFormat', 'layers', 'language', 'arrangement', 'handAssigned'].includes(k));
  if (extra !== undefined) return { field: `${at}.${extra}`, detail: 'is not a field of a keymap' };
  if (typeof keymap.sourceFormat !== 'string' || keymap.sourceFormat === '') return { field: `${at}.sourceFormat`, detail: 'must be a non-empty string' };
  if (!Array.isArray(keymap.layers) || keymap.layers.length !== 1) {
    return { field: `${at}.layers`, detail: `must hold exactly one layer (the one the keycaps print); got ${Array.isArray(keymap.layers) ? keymap.layers.length : JSON.stringify(keymap.layers)}` };
  }
  const layer: unknown = keymap.layers[0];
  if (!isObject(layer) || typeof layer.name !== 'string' || !isObject(layer.bindings)) return { field: `${at}.layers[0]`, detail: 'needs a name and a bindings record' };
  const extraLayer = Object.keys(layer).find((k) => k !== 'name' && k !== 'bindings');
  if (extraLayer !== undefined) return { field: `${at}.layers[0].${extraLayer}`, detail: 'is not a field of a keymap layer' };
  for (const [key, binding] of Object.entries(layer.bindings)) {
    if (typeof binding !== 'string') return { field: `${at}.layers[0].bindings.${key}`, detail: 'must be a string' };
  }
  for (const field of ['language', 'arrangement'] as const) {
    if (keymap[field] !== undefined && typeof keymap[field] !== 'string') return { field: `${at}.${field}`, detail: 'must be a string when present' };
  }
  if (keymap.arrangement !== undefined && keymap.language === undefined) return { field: `${at}.arrangement`, detail: 'needs a language' };
  if (keymap.handAssigned !== undefined && (!Array.isArray(keymap.handAssigned) || keymap.handAssigned.some((id) => typeof id !== 'string'))) {
    return { field: `${at}.handAssigned`, detail: 'must be a list of switch ids' };
  }
  return null;
}
