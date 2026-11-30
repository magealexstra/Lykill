/**
 * HardwareGaugeModal.selection.ts -- the picker's check-state rules: a parent
 * box is checked when every item under it is, clear when none is, mixed otherwise; toggling a parent
 * checks every item under it unless all already are, in which case it clears them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type CheckState = 'checked' | 'clear' | 'mixed';

export function checkStateOf(ids: readonly string[], selected: ReadonlySet<string>): CheckState {
  const n = ids.filter((id) => selected.has(id)).length;
  if (n === 0) return 'clear';
  return n === ids.length ? 'checked' : 'mixed';
}

export function toggleIds(ids: readonly string[], selected: ReadonlySet<string>): Set<string> {
  const next = new Set(selected);
  if (checkStateOf(ids, selected) === 'checked') ids.forEach((id) => next.delete(id));
  else ids.forEach((id) => next.add(id));
  return next;
}
