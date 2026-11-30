/**
 * partPicker.caps -- the cap sizes a part supports, as the picker's dropdown lists them. Pure
 * data and rules, no React. A switch's cap is its resolved keycap profile's (`resolveKeyPart`: the board's profile on
 * the board's own standard, else the standard's cap); the sizes that profile supports are the ones the catalog's
 * keycap family has models for (`keycaps/<family>/caps`, its GLB list), among the standard set. A rotary part has no
 * cap today: no sizes, no dropdown.
 *
 * A size grows along the row (`unitWidth`, HORIZONTAL) or along the column (`unitHeight`, VERTICAL, the dactyls' 1.5u
 * thumbs); the other axis stays 1. The picker shows an orientation selector on top (Horizontal,
 * Vertical) and one listing of the sizes under it. A cap size is the pair, written `<unitWidth>x<unitHeight>`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { PERIPHERAL_LIST } from '@/data/peripheralCatalog';
import { resolveKeyPart, type BoardPartSelection } from '@/components/viewport/keyModels/keyModels.keyPart';
import type { KeycapProfile } from '@/types/keyboardTypes';
import type { LykillKeyPart, LykillKeySocket } from '@/types/lykillBoard.keyPart';

/** The cap sizes offered, in units: only the widths a cap model exists for (`resolveKeycapModelPath` picks 1, 1.25,
 * 1.5 or 2; a width with no model drew as the next one down and read wrong against its keep-out). */
const STANDARD_CAP_SIZES: readonly number[] = [1, 1.25, 1.5, 2];

/** A cap's size: its units along the row and along the column. */
export interface CapSize {
  unitWidth: number;
  unitHeight: number;
}

/** The way a cap grows: along the row (horizontal) or along the column (vertical). */
export type CapAxis = 'horizontal' | 'vertical';

/** The dropdown's value of `size`. */
export const capValue = (size: CapSize): string => `${size.unitWidth}x${size.unitHeight}`;

/** The size a dropdown value names. */
export function capOfValue(value: string): CapSize {
  const [w, h] = value.split('x').map(Number);
  return { unitWidth: w, unitHeight: h };
}

/** The label of a size: `1u`, `1.5u horizontal`, `1.5u vertical`, or both figures for a size growing along both axes. */
export function capLabel(size: CapSize): string {
  const { unitWidth: w, unitHeight: h } = size;
  if (w === 1 && h === 1) return '1u';
  if (h === 1) return `${w}u horizontal`;
  if (w === 1) return `${h}u vertical`;
  return `${w}u x ${h}u`;
}

/** The axis a size grows along (a 1u cap reads horizontal). */
export const capAxisOf = (size: CapSize): CapAxis => (size.unitHeight > 1 && size.unitWidth === 1 ? 'vertical' : 'horizontal');

/** The units a size grows to along its axis. */
export const capUnitsOf = (size: CapSize): number => Math.max(size.unitWidth, size.unitHeight);

/** The size of `units` along `axis`. */
export const capOfAxis = (units: number, axis: CapAxis): CapSize =>
  axis === 'vertical' ? { unitWidth: 1, unitHeight: units } : { unitWidth: units, unitHeight: 1 };

/** The sizes the keycap family of `profile` has models for, among the standard set, ascending. */
function capSizesOfProfile(profile: string): number[] {
  const wanted = profile.toLowerCase().replace(/_/g, '');
  const entry = PERIPHERAL_LIST.find((e) => e.category === 'keycaps' && e.variant === 'caps' && e.family.replace(/_/g, '') === wanted);
  const sizes = new Set<number>();
  for (const path of entry?.glbPaths ?? []) {
    const match = /-(\d+(?:\.\d+)?)\.glb$/.exec(path);
    if (match) sizes.add(Number(match[1]));
  }
  return STANDARD_CAP_SIZES.filter((s) => sizes.has(s));
}

/**
 * The sizes listed, ascending, each once (the orientation selector gives the axis). With a `part` they are the sizes of
 * that part's cap (`resolveKeyPart`: its profile in `socket` on `board`); with none (the selected keys hold different
 * parts) the sizes of the board's profile. `style` is a cap style the user chose: its sizes in place of either. Empty
 * when the part supports no cap (a rotary part). `held` are the sizes the keys hold: their units are listed even when
 * the profile's models do not carry them, so the listing never misreads what the keys hold.
 */
export function capSizes(
  part: LykillKeyPart | undefined, socket: LykillKeySocket | undefined, board: BoardPartSelection,
  held: readonly CapSize[], style?: KeycapProfile,
): number[] {
  let profile: string = board.keycapProfile;
  if (part) {
    const resolved = resolveKeyPart({ part, socket }, board);
    if (resolved.kind !== 'switch') return [];
    profile = resolved.keycapProfile;
  }
  const sizes = capSizesOfProfile(style ?? profile);
  if (sizes.length === 0) return [];
  const listed = new Set([1, ...sizes, ...held.map(capUnitsOf)]);
  return [...listed].sort((a, b) => a - b);
}
