/**
 * shellRim.taper.ts -- the flat engine's thickened rim. Engine-neutral: pure functions and constants, no store, no
 * three.js, no WASM. The welled engine has no rim: its walls leave the plate's own edge at its own depth
 * (`sculpted/sculptedWalls/sculptedWalls.rim.ts`).
 *
 * The rule:
 *   - The socket zone keeps its own thickness (the socket band's depth, the standard's own: 5.00 mm on MX,
 *     2.50 on Choc v2).
 *   - From `RIM_TAPER_START_MM` out of each socket body's edge the plate thickens at 45 degrees
 *     (`RIM_TAPER_SLOPE`, 1 mm of thickness per 1 mm of distance) to the rim thickness, measured along
 *     the socket's own up. Between sockets the plate stays at the socket zone's thickness.
 *   - The thickening is added on the bottom only; the top stays at the collar plane.
 *   - The rim thickness is the Switch Plate panel's control (`rimThicknessMm`), from the socket zone's thickness
 *     (no thickening, the default) up to `RIM_THICKNESS_MAX_MM`. The flat engine raises its wall to keep the rim
 *     clear of the keys' boxes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ShellRimStoreFields } from '@/types/keyboardTypes.shellRim';

/** Where the taper starts, mm out from a socket body's edge. */
export const RIM_TAPER_START_MM = 2;
/** Thickness gained per mm of distance past the start: 1, a 45-degree underside (prints unsupported
 * with the plate on top). */
export const RIM_TAPER_SLOPE = 1;
/** The slider's top, mm: more risks screw lengths and boss placement. */
export const RIM_THICKNESS_MAX_MM = 8;
/** The slider's step, mm. */
export const RIM_THICKNESS_STEP_MM = 1;

export const DEFAULT_SHELL_RIM_STORE_FIELDS: Readonly<ShellRimStoreFields> = Object.freeze({ rimThicknessMm: null });

/** A rim thickness held to the slider's range: at least the socket zone's thickness, at most 8 mm. */
function clampRimThicknessMm(mm: number, zoneMm: number): number {
  return Math.min(Math.max(zoneMm, RIM_THICKNESS_MAX_MM), Math.max(zoneMm, mm));
}

/** The rim thickness the flat engine builds with over a socket zone `zoneMm` thick: the stored value, or the zone
 * itself, held to the range. */
export function resolveRimThicknessMm(stored: number | null | undefined, zoneMm: number): number {
  const mm = typeof stored === 'number' && Number.isFinite(stored) ? stored : zoneMm;
  return clampRimThicknessMm(mm, zoneMm);
}
