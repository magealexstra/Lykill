/**
 * The ergonomic mode: a switch of two, not a catalogue.
 *
 *   flat       -- the board renders as its board file describes it
 *   ergonomic  -- curvature is applied on top, from the cards of Matrix's Welled level
 *
 * **There are no named shapes.** Curvature, splay, column stagger and every other
 * ergonomic parameter live on that level and nowhere else, so a mode can never
 * overwrite what the user has dialled in.
 *
 * **Tenting is not an ergonomic parameter and is not here.** Tenting tilts the
 * whole assembly on its stand; it changes nothing about the key well's shape.
 *
 * This file carries no geometry -- only which of the two modes is active.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type ErgonomicMode = 'flat' | 'ergonomic';

export const DEFAULT_ERGONOMIC_MODE: ErgonomicMode = 'flat';

export const isErgonomicMode = (mode: string | null | undefined): boolean =>
  mode === 'ergonomic';
