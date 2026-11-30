/**
 * Small hardware-catalog type aliases (socket/keycap/thumb-cluster/border
 * primitives) for `keyboardTypes.ts`.
 *
 * Family-prefixed sidecar, the same convention as `keyboardTypes.rowColumnGap.ts`.
 * Re-exported from `keyboardTypes.ts`, so every import path
 * (`from '@/types/keyboardTypes'`) reaches these types; this file carries no
 * behaviour, only the type definitions, and imports nothing back from `keyboardTypes.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type SwitchType = 'MX' | 'ChocV2' | 'ChocV1' | 'KS33';

/** A key socket's id: the `id` of a key socket folder's `part` block in the peripheral catalog. */
export type SocketVariant = string;

export type LedOrientation = 'auto_hand' | 'north' | 'south';

/**
 * A socket GLB's BAND (written by `npm run sockets:measure -- --bands` into its folder's `dimensions.json`): the longest z range over
 * which the body's outer section is one constant rectangle, mm, in the GLB's own file frame. `datumShiftMm` puts the
 * band's top at z 0; `aboveMm` stands over the band, `belowMm` hangs under it; `solids` is the GLB's body count.
 */
export interface SocketBandScan {
  path: string;
  widthXMm: number;
  lengthYMm: number;
  centreXMm: number;
  centreYMm: number;
  bandBottomZMm: number;
  bandTopZMm: number;
  heightMm: number;
  datumShiftMm: number;
  aboveMm: number;
  belowMm: number;
  solids: number;
  sha256: string;
  measured: string;
}

/** What one socket folder declares of a socket variant: a variant that takes several standards on separate models (the
 * direct-solder socket's Choc V1 and Choc V2 bodies) is declared by one folder per model. */
export interface SocketModelEntry {
  /** The folder under `assets/peripherals/`. */
  folder: string;
  /** The switch standards this folder's model takes. */
  takes: readonly SwitchType[];
  /** The keep-out distance the model needs, mm. */
  clearanceMm: number;
  /** The model's physical depth, mm. */
  modelHeightMm: number;
  /** The model's web path; '' where the folder names its models by LED side. */
  path: string;
  /** A model per LED side, web paths. */
  ledSides?: { north: string; south: string };
}

export interface SocketVariantOption {
  id: SocketVariant;
  label: string;
  sublabel: string;
  /** The largest keep-out distance any of its models needs, mm (`getSocketClearanceMm` gives a standard's own). */
  clearanceMm: number;
  supportedSwitches: SwitchType[];
  /** The folders that declare it, one per model. */
  models: readonly SocketModelEntry[];
  /**
   * The ONE source of the socket's physical model height (top collar to bottom face): `socketModelHeightMmOf` resolves
   * against this field and nothing else. It is the physical thickness and wins over `clearanceMm`, a keep-out distance
   * with a different meaning. A single number when every supported switch shares one height; a per-switch-type record
   * when the folders differ (the direct-solder socket's V1 and V2 bodies).
   */
  modelHeightMm: number | Partial<Record<SwitchType, number>>;
  /** Made for hand wiring: it has no seat on a PCB, so the picker refuses it in PCB mode. */
  handWiredOnly: boolean;
  /** Made for a PCB: it has no seat on a hand-wired board. */
  pcbOnly: boolean;
  /** Offered only on a board whose key pitch is at least this on both axes, mm (19.05 is MX pitch); absent: any board. */
  minBoardPitchMm?: number;
  /**
   * How far the switch's base stands above the socket's top face, mm: -1 on the MX inset (the switch's 1 mm shoulder
   * in its 1 mm recess), 0 on the rest. The key's pose places the switch; its socket stands this far below the switch's
   * base, and the plate with it (`computeSocketCriticalPoints`, `resolveSocketSeatAboveMm`).
   */
  switchSeatAboveSocketMm: number;
  /** The band of each GLB this entry mounts (one per LED side or switch standard), written by the band scan. */
  band: readonly SocketBandScan[];
}

/**
 * The roster is exactly the profiles with real keycap GLB assets under
 * `assets/peripherals/keycaps/<profile>/caps/`; a profile without assets is not
 * listed. `ChocV1` is the one V1 profile. `SA` and `MT3` have complete 24-file
 * sculpted sets. `MA` and `XDA` are uniform: one 4-file set (1, 1.25, 1.5, 2u), the same cap on every row.
 */
export type KeycapProfile =
  | 'Cherry'
  | 'OEM'
  | 'DSA'
  | 'XDA'
  | 'MA'
  | 'SA'
  | 'MT3'
  | 'DES'
  | 'ChocV1';

export type BorderEditTarget = 'none' | 'faceplate' | 'wall_bottom';
// The flat plate's perimeter is derived from the sockets, so there is no initial shape to seed.

/** A switch standard, as the store spells it. */
export type SwitchFamily = SwitchType;

/** An LED side of a socket. */
export type LedSide = 'north' | 'south';
