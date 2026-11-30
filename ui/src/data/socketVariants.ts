/**
 * Socket variants and the lookups over them: the key sockets the peripheral catalog declares (`partCatalog.sockets.ts`
 * makes the options from the socket folders' `part` blocks, `partCatalog.ts` binds them), their clearances, physical
 * depths, plate heights and footprints, and which board offers which.
 *
 * A socket's physical model height is its folder's `modelHeightMm` (GLB/STEP-measured), read here
 * (`resolveSocketModelHeightMm`) for `socketModelHeightMmOf` (`switchGeometry.ts`); a new socket folder is one `part`
 * block, with no per-variant branch.
 *
 * The PLATE HEIGHT is a different number from the body's depth: the socket's OWN scanned BAND height
 * (`resolveSocketBandHeightMm`), so the MX inset sockets' plate is 5.00, the MX PCB socket's 4.00, the direct-solder Choc's
 * 2.20 and the One-for-All's 3.00. Nothing declares a plate height; a body deeper than the plate hangs below it.
 *
 * `clearanceMm` has its own, different meaning (a keep-out distance, not the physical model height). Where the two
 * numbers disagree (plum_twist 9.12 vs 9.52, direct-solder Choc 2.20 vs 2.5) each keeps its own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SocketVariant, SocketVariantOption, SwitchType } from '@/types/keyboardTypes';
import type { SocketModelEntry } from '@/types/keyboardTypes.catalogEnums';
import { CATALOG_SOCKETS } from './partCatalog';

/** Every key socket variant the catalog declares, by label. */
export const SOCKET_VARIANT_OPTIONS: SocketVariantOption[] = CATALOG_SOCKETS.variants;

/**
 * Resolves a socket id string to its `SocketVariantOption` entry. Exact-id
 * lookup only (case and surrounding whitespace ignored), never substring matching.
 */
export function findSocketVariantOption(
  socketVariant?: string | null
): SocketVariantOption | undefined {
  const normId = (socketVariant || '').toLowerCase().trim();
  return SOCKET_VARIANT_OPTIONS.find((o) => o.id === normId);
}

/**
 * The model a variant mounts on `switchType`: its only model where one folder declares it, else the folder that takes
 * the switch's standard. `undefined` for an id the catalog does not declare and for a standard no folder of a
 * several-folder variant takes (the direct-solder socket on MX).
 */
export function findSocketModelEntry(
  socketVariant: string | null | undefined,
  switchType: SwitchType
): SocketModelEntry | undefined {
  const option = findSocketVariantOption(socketVariant);
  if (!option) return undefined;
  if (option.models.length === 1) return option.models[0];
  return option.models.find((m) => m.takes.includes(switchType));
}

/** The band rows of the folder whose model a variant mounts on `switchType` (`findSocketModelEntry`); empty for an id
 * the catalog does not know, for a standard none of its folders takes and for a folder with no band row. */
function bandRowsOf(socketVariant: string | null | undefined, switchType: SwitchType) {
  const entry = findSocketModelEntry(socketVariant, switchType);
  if (!entry) return [];
  return (findSocketVariantOption(socketVariant)?.band ?? []).filter((r) => r.path.startsWith(`assets/peripherals/${entry.folder}/`));
}

/** A socket variant's body footprint on `switchType`: the widest band row of the folder that declares its model, or
 * `undefined` for an id the catalog does not know and for a model with no band row. */
export function resolveSocketFootprintMm(
  socketVariant: string | null | undefined,
  switchType: SwitchType,
):{ widthXMm: number; lengthYMm: number } | undefined {
  const rows = bandRowsOf(socketVariant, switchType);
  if (rows.length === 0) return undefined;
  return { widthXMm: Math.max(...rows.map((r) => r.widthXMm)), lengthYMm: Math.max(...rows.map((r) => r.lengthYMm)) };
}

/**
 * A socket variant's physical model height, mm, on `switchType`: the variant's one figure, or, for a variant whose
 * folders each declare their own, the figure of the folder that takes the switch's standard. Throws, named, for an id
 * the catalog does not declare and for a variant no folder of which takes the standard.
 */
export function resolveSocketModelHeightMm(
  socketVariant: string | null | undefined,
  switchType: SwitchType
): number {
  const entry = findSocketVariantOption(socketVariant);
  if (!entry) {
    throw new Error(`socket '${socketVariant}' is declared by no socket folder (socketVariants.ts)`);
  }
  if (typeof entry.modelHeightMm === 'number') {
    return entry.modelHeightMm;
  }
  const own = entry.modelHeightMm[switchType];
  if (typeof own !== 'number') {
    throw new Error(`socket '${socketVariant}' has no model height for switch type '${switchType}': none of its folders takes it (socketVariants.ts)`);
  }
  return own;
}

/**
 * A socket's scanned BAND height, mm, on `switchType`: the `heightMm` of the band row of the folder whose model the
 * variant mounts on the switch (`findSocketModelEntry`; `socketBandDepthMm` reads it too). `undefined` for an id the
 * catalog does not declare, for a standard none of its folders takes and for a folder with no band row: every caller
 * refuses it by name.
 */
export function resolveSocketBandHeightMm(
  socketVariant: string | null | undefined,
  switchType: SwitchType
): number | undefined {
  return bandRowsOf(socketVariant, switchType)[0]?.heightMm;
}

/**
 * How far the switch's base stands above a socket variant's top face, mm: its folder's `seatAboveMm`
 * (`switchSeatAboveSocketMm`): -1 on the MX inset sockets (the switch's shoulder in its recess), 0 on the rest. 0 for an id the
 * catalog does not declare: nothing is known of its body, and the collisions bar already names such a socket
 * (`keyKeepOutBox`'s refusal).
 */
export function resolveSocketSeatAboveMm(socketVariant: string | null | undefined): number {
  return findSocketVariantOption(socketVariant)?.switchSeatAboveSocketMm ?? 0;
}

/**
 * Returns clearance in mm for a given socket variant and switch type: the keep-out distance of the folder that takes
 * the switch, else the variant's largest. Throws, named, for an id the catalog does not declare.
 */
function getSocketClearanceMm(
  variant: SocketVariant,
  switchType: SwitchType
): number {
  const own = findSocketModelEntry(variant, switchType);
  if (own) return own.clearanceMm;
  const opt = findSocketVariantOption(variant);
  if (!opt) throw new Error(`socket '${variant}' is declared by no socket folder (socketVariants.ts)`);
  return opt.clearanceMm;
}

/**
 * Returns all socket variant options compatible with a given switch type,
 * with per-switch clearance values populated.
 */
export function getSocketVariantsForSwitch(switchType: SwitchType): SocketVariantOption[] {
  return SOCKET_VARIANT_OPTIONS
    .filter((opt) => opt.supportedSwitches.includes(switchType))
    .map((opt) => ({
      ...opt,
      clearanceMm: getSocketClearanceMm(opt.id, switchType),
    }));
}

/**
 * Checks whether a given socket variant is compatible with a switch type.
 */
export function isSocketVariantCompatible(
  variant: SocketVariant,
  switchType: SwitchType
): boolean {
  const opt = SOCKET_VARIANT_OPTIONS.find((o) => o.id === variant);
  if (!opt) return false;
  return opt.supportedSwitches.includes(switchType);
}

/**
 * Returns the default socket variant for a given switch type. On a PCB board in PCB mode (`context.pcb`) it is the
 * socket made for the PCB (`pcbOnly`, as its declaration says) when the type has one; with none, the plain default
 * when a PCB takes it (not `handWiredOnly`), else the first socket a PCB takes. Everywhere else it is the plain default.
 * The one default every caller reads.
 */
export function getDefaultSocketVariant(switchType: SwitchType, context: { pcb: boolean } = { pcb: false }): SocketVariant {
  const plain: SocketVariant = switchType === 'KS33' ? 'one_for_all'
    : switchType === 'ChocV2' || switchType === 'ChocV1' ? 'direct_solder' : 'mx_inset_all';
  if (!context.pcb) return plain;
  const takenByPcb = getSocketVariantsForSwitch(switchType).filter((o) => !o.handWiredOnly);
  const own = takenByPcb.find((o) => o.pcbOnly) ?? takenByPcb.find((o) => o.id === plain) ?? takenByPcb[0];
  return own ? own.id : plain;
}

/**
 * The socket a board holds once its mode is known: `held` stays when `switchType` takes it and the mode does not
 * refuse it (`socketVariantRefusal`), else the mode's default (`getDefaultSocketVariant`). On entering PCB mode the
 * type's plain default is not a choice and gives way to the PCB socket; any other socket the mode lists stands.
 */
export function socketVariantForMode(held: SocketVariant, switchType: SwitchType, pcb: boolean): SocketVariant {
  const listed = isSocketVariantCompatible(held, switchType)
    && socketVariantRefusal(held, { pcb, boardPitchMm: Infinity }) === null;
  const plainGivesWay = pcb && held === getDefaultSocketVariant(switchType);
  return listed && !plainGivesWay ? held : getDefaultSocketVariant(switchType, { pcb });
}

/** What decides whether a board offers a socket (`socketVariantRefusal`). */
interface SocketOfferContext {
  /** A PCB board in PCB mode: a socket made for hand wiring has no seat on it. */
  pcb: boolean;
  /** The board's key pitch, mm: the smaller of its two axes (the standard's, as the keep-out reads it). */
  boardPitchMm: number;
}

/**
 * Why a board does not offer `socketVariant`, or null when it does: a socket made for hand wiring
 * (`handWiredOnly`) on a PCB board in PCB mode, a socket made for a PCB (`pcbOnly`) anywhere else, and a socket built
 * for a larger pitch (`minBoardPitchMm`) on a board whose pitch is smaller. The one rule the picker reads.
 */
export function socketVariantRefusal(socketVariant: string | null | undefined, context: SocketOfferContext): string | null {
  const entry = findSocketVariantOption(socketVariant);
  if (!entry) return null;
  if (entry.handWiredOnly && context.pcb) {
    return `This board is a PCB board in PCB mode, and the ${entry.label} socket is made for hand wiring: it has no seat on a PCB.`;
  }
  if (entry.pcbOnly && !context.pcb) {
    return `This board is not a PCB board in PCB mode, and the ${entry.label} socket is made for a PCB: it has no seat on a hand-wired board.`;
  }
  if (entry.minBoardPitchMm !== undefined && context.boardPitchMm < entry.minBoardPitchMm - 1e-9) {
    return `The ${entry.label} socket is built for boards at ${entry.minBoardPitchMm} mm pitch (MX); this board's pitch is ${context.boardPitchMm} mm.`;
  }
  return null;
}
