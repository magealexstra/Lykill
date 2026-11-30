/**
 * The QMK key catalog: types.
 *
 * Data only, no UI. Source: QMK firmware (skemma copy `reference/qmk_firmware`), keycodes spec
 * version 0.0.9 (`data/constants/keycodes/`, built into `quantum/keycodes.h`).
 * Relative imports only (the Vite config may load this family).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The overlay's tabs, in order: the 100% board first, then the rest as QMK groups them. */
export type QmkTabId = 'board' | 'extra' | 'shifted' | 'media' | 'layers';

/** One key the overlay offers, with no argument. */
export interface QmkKey {
  /** QMK's canonical name, as written in a keymap (`KC_ENTER`). */
  readonly name: string;
  /** QMK's other names for the same key (`KC_ENT`). */
  readonly aliases: readonly string[];
  /** Keycap text: a symbol or an abbreviation. */
  readonly symbol: string;
  /** QMK's human name, what a search matches (`Play/Pause`). */
  readonly label: string;
  readonly tab: QmkTabId;
  /** The legend line for a non-standard key: what it does. Absent for the standard keys. */
  readonly legend?: string;
  /** The character the key types with Shift on a US board (`!` on `KC_1`). */
  readonly shift?: string;
}

/** What an argument of a key that takes arguments is, as far as printing a legend needs to know. */
export type QmkArgKind = 'layer' | 'basicKeycode' | 'modMask';

/**
 * A key that takes arguments, as a keymap already holds it (`LT(1,KC_SPC)`, `LCTL_T(KC_A)`): what a keycap prints for
 * it. Read-only; the overlay offers none of these.
 */
export interface QmkArgKey {
  /** QMK's canonical name (`LT`). */
  readonly name: string;
  readonly aliases: readonly string[];
  /** The kind of each argument, in order. */
  readonly args: readonly QmkArgKind[];
  readonly symbol: string;
  /**
   * The small legend under the basic key it carries, for a key whose own name says what it adds (`LCtl` under a
   * mod-tap's tap key, `LCtl+` under a wrapped key). Absent where an argument says it (LT's layer, MT's mods) or the
   * key carries no basic key.
   */
  readonly sub?: string;
}

/** One tab of the overlay. */
export interface QmkTab {
  readonly id: QmkTabId;
  readonly label: string;
}
