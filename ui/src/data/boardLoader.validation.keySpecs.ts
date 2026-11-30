/**
 * boardLoader.validation.keySpecs -- the board file's spec table checked at load time (`validateBoardKeySpecs`): the
 * table's entries and the entry each key names.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '../types/lykillBoard';
import { KEY_SPEC_FIELDS } from './boardLoader.keySpecs';
import { fail, isRecord } from './boardLoader.validation.fail';

/**
 * The board's `keySpecs`, when present: a non-empty list of entries, each holding only the fields a key's spec holds
 * (`KEY_SPEC_FIELDS`): a `part` and a `socket` that are non-empty text, a `keycapProfile` among `profiles` (the app's), a `unitWidth` and a
 * `unitHeight` that are positive numbers. A key's `spec` is a whole number inside the table, and only a board with a
 * table has one.
 */
export function validateBoardKeySpecs(board: LykillBoard, source: string, profiles: readonly string[]): void {
  const id = board.id ?? '(missing id)';
  const specs: unknown = board.keySpecs;
  if (specs !== undefined) {
    if (!Array.isArray(specs) || specs.length === 0) fail(id, source, 'keySpecs', 'must be a non-empty list when present');
    specs.forEach((entry: unknown, i) => {
      const at = `keySpecs[${i}]`;
      if (!isRecord(entry)) fail(id, source, at, 'must be an object');
      for (const [field, value] of Object.entries(entry)) {
        if (!(KEY_SPEC_FIELDS as readonly string[]).includes(field)) fail(id, source, `${at}.${field}`, `is not a field of a key's spec (${KEY_SPEC_FIELDS.join(', ')})`);
        if ((field === 'part' || field === 'socket') && (typeof value !== 'string' || value === '')) fail(id, source, `${at}.${field}`, `must be non-empty text; got ${JSON.stringify(value)}`);
        if (field === 'keycapProfile' && !(typeof value === 'string' && profiles.includes(value))) {
          fail(id, source, `${at}.keycapProfile`, `must be one of ${profiles.join(', ')}; got ${JSON.stringify(value)}`);
        }
        if ((field === 'unitWidth' || field === 'unitHeight') && !(typeof value === 'number' && Number.isFinite(value) && value > 0)) {
          fail(id, source, `${at}.${field}`, `must be a positive number; got ${JSON.stringify(value)}`);
        }
      }
    });
  }
  const size = Array.isArray(specs) ? specs.length : 0;
  for (const sw of board.switches) {
    if (sw.spec === undefined) continue;
    if (!Number.isInteger(sw.spec) || sw.spec < 0 || sw.spec >= size) {
      fail(id, source, `switches[${sw.id}].spec`, `must be the index of an entry of keySpecs (${size} in the file); got ${JSON.stringify(sw.spec)}`);
    }
  }
}
