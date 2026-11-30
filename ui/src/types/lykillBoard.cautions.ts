// lykillBoard.cautions.ts
// The board file's accepted cautions (`LykillBoard.acceptedCautions`): each a caution of the collisions bar the user
// has read and chosen to build with. A leaf module (types and one shape check), so the schema, the loader and the
// board write server read it without reading each other.

/**
 * One accepted caution: the line it accepts, by what makes it that line. `kind` is the bar's kind of the line (a
 * collision kind, or `fragile_web` for a socket throat under the minimum), `side` the half it stands on, `keys` the
 * bodies it names (keys by id, parts by the name the line lists them), sorted. A line that measures a figure
 * (`figureMm`: a web's thickness, a pair's clearance) is accepted at that figure: the same line read worse by more than
 * the checks' 0.1 mm is a new caution. A line that measures none is accepted by its words (`message`): any change of
 * them is a new caution. One of `figureMm` and `message` is always present.
 */
export interface LykillAcceptedCaution {
  kind: string;
  side: 'left' | 'right';
  keys: string[];
  figureMm?: number;
  message?: string;
}

/** The first problem of a board's `acceptedCautions`, as the field and what is wrong with it; null where it passes or
 * is absent. */
export function acceptedCautionsProblem(list: unknown): { field: string; detail: string } | null {
  if (list === undefined) return null;
  if (!Array.isArray(list)) return { field: 'acceptedCautions', detail: 'must be a list when present' };
  for (let i = 0; i < list.length; i++) {
    const at = `acceptedCautions[${i}]`;
    const entry: unknown = list[i];
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return { field: at, detail: 'must be an object' };
    const e = entry as Record<string, unknown>;
    if (typeof e.kind !== 'string' || e.kind === '') return { field: `${at}.kind`, detail: 'must be a non-empty string' };
    if (e.side !== 'left' && e.side !== 'right') return { field: `${at}.side`, detail: 'must be left or right' };
    if (!Array.isArray(e.keys) || e.keys.some((k) => typeof k !== 'string')) return { field: `${at}.keys`, detail: 'must be a list of strings' };
    if (e.figureMm !== undefined && (typeof e.figureMm !== 'number' || !Number.isFinite(e.figureMm))) return { field: `${at}.figureMm`, detail: 'must be a finite number when present' };
    if (e.message !== undefined && typeof e.message !== 'string') return { field: `${at}.message`, detail: 'must be a string when present' };
    if ((e.figureMm === undefined) === (e.message === undefined)) return { field: at, detail: 'must carry exactly one of figureMm and message' };
    const known = new Set(['kind', 'side', 'keys', 'figureMm', 'message']);
    const extra = Object.keys(e).find((k) => !known.has(k));
    if (extra !== undefined) return { field: `${at}.${extra}`, detail: 'is not a field of an accepted caution' };
  }
  return null;
}
