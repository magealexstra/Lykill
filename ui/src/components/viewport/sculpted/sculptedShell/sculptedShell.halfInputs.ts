/**
 * sculptedShell.halfInputs.ts -- a half's edits and baseplate input derived from plain values: the one derivation the
 * app's hook and the plate check share.
 */

import { type SculptedEditInputs } from '../sculptedEdits';
import type { FastenerMode } from '@/types/keyboardTypes';
import { magnetJointFor } from '@/data/hardwareCatalog';
import type { SculptedShellBaseplateInput } from './sculptedShell.mounting';
import type { FeetSettings } from '../../enclosure/baseplateGenerator.legs';
import type { FootSpot } from '@/types/keyboardTypes.feet';
import type { InsertBoreTolerances, MagnetHardwareSize, MagnetSeatTolerances, ScrewHeadStyle, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import type { HoleRecord } from '@/types/keyboardTypes.holes';
import type { HoleCut } from '../../holes/holes.cut';
import type { SculptedShellHoles } from './sculptedShell.buildTypes';

/** The plain values a half's `edits` and `baseplate` are derived from: the store's fields under their
 * own names, gathered by the caller (the hook from its selections, `plateCheck.halfInputs.ts` from the
 * initial state). */
export interface SculptedHalfInputSource {
  /** The half's edit inputs with the resolved board height; carried through whole. */
  edits: SculptedEditInputs;
  flangeEnabled: boolean;
  standoffScrewSize: StandoffScrewSize;
  baseplateThicknessMm: number;
  screwHeadStyle: ScrewHeadStyle;
  /** The Desk Interaction card's fields (the feet, their pocket, the legs, the mount leg), and the half's own placed
   * feet and mount leg's place (`placedFeet{Side}`, `mountLegAt{Side}`), in its own frame. */
  feet: FeetSettings;
  placedFeet: FootSpot[];
  mountLegAt: { x: number; y: number } | null;
  /** The least screws the user asks for (`fastenerMinCount`). */
  fastenerMinCount: number;
  /** The baseplate joint (`fastenerMode`, `magnetSize`). */
  fastenerMode: FastenerMode;
  magnetSize: MagnetHardwareSize;
  /** The Export tab's hardware tolerances (`insertBoreToleranceMm`, `magnetSeatToleranceMm`). */
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
  magnetSeatToleranceMm: MagnetSeatTolerances | undefined;
}

/**
 * The `edits` and the `baseplate` of a half's build, from plain values. The one derivation the app's hook
 * (`useSculptedShell`) and the plate check (`plateCheck.halfInputs.ts`) share, so an input added to the build
 * cannot be read by one and not the other.
 */
export function sculptedHalfInputParts(src: SculptedHalfInputSource): {
  edits: SculptedEditInputs;
  baseplate: SculptedShellBaseplateInput | null;
} {
  const edits: SculptedEditInputs = { ...src.edits };
  const baseplate: SculptedShellBaseplateInput | null = src.flangeEnabled ? null : {
    screwSize: src.standoffScrewSize,
    baseplateThicknessMm: src.baseplateThicknessMm,
    headStyle: src.screwHeadStyle,
    askedScrewCount: src.fastenerMinCount,
    feet: { settings: src.feet, placed: src.placedFeet, mountAt: src.mountLegAt },
    magnet: magnetJointFor(src.fastenerMode, src.magnetSize, src.magnetSeatToleranceMm),
    insertBoreToleranceMm: src.insertBoreToleranceMm,
  };
  return { edits, baseplate };
}

/** The half's `holes` input: the Cutter's holes of `side`, then its bored parts' bores laid on its surfaces
 * (`bores`, `holes.frames.ts` `boreHolesOf`); `null` with none. The app's hook and the plate check both take it from here. */
export function sculptedHalfHoles(holes: readonly HoleRecord[], side: 'left' | 'right', bores: readonly HoleCut[] = []): SculptedShellHoles | null {
  const records: HoleCut[] = [...holes.filter((h) => h.side === side), ...bores];
  return records.length ? { records } : null;
}
