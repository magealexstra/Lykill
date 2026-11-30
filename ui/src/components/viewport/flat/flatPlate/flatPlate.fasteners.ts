/**
 * flatPlate.fasteners.ts -- the plate's case screws and their head recesses.
 *
 * Positions in, holes out. The positions are the faceplate holes the half builds its bosses at
 * (`enclosure.faceplateFasteners`, out of `useEnclosureGeometries.sideBuilder/`): the left half's solved set or the
 * user's one placement (`fastenerPositions`) on its line (`placedHolesOnLine`), and on the right half the left's
 * holes mirrored by the side builder; nothing is mirrored or moved here.
 *
 * Every hole is sized from the faceplate joint's screw, `faceplateScrewSize` (the screw the faceplate
 * bosses hold): the catalog's clearance diameter through the plate, and its head
 * recess (`faceplateScrewHeadStyle`) from the top face (`shell/shellHeadRecess`, the same recess the baseplates cut). The plate
 * cuts both in 3D after its 2D section is extruded (`flatPlate.headRecess.ts`): a countersink is a
 * cone, which no 2D section can hold.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  DEFAULT_SCREW_HEAD_STYLE,
  resolveScrewHardware,
  type ScrewHeadStyle,
  type StandoffScrewSize,
} from '@/data/hardwareCatalog';
import { headRecessProfile } from '../../shell/shellHeadRecess';
import type {
  FlatPlateFastenerHole,
  FlatPlateFasteners,
  FlatPlateFastenerSource,
} from './flatPlate.types';
import type { FlatPlateInsertColumns } from './flatPlate.insertColumns';

/** A position from the wall solve or from the user's own placement. */
export interface FlatPlateFastenerPosition {
  x: number;
  y: number;
}

/** The board's head style, and with hidden screws the inserts the plate takes instead. */
export interface FlatPlateHeadInput {
  style: ScrewHeadStyle;
  hidden?: FlatPlateInsertColumns | null;
}

/**
 * The fastener holes for one half, sized from `screwSize` (the store's `faceplateScrewSize`).
 *
 * `positions` are taken as given (see the file header: the mirror lives in the solve, not here).
 * `source` records whether they were solved or user-placed, so the stamp and the report can tell
 * the two apart.
 */
export function resolveFlatPlateFasteners(
  positions: readonly FlatPlateFastenerPosition[] | undefined,
  screwSize: StandoffScrewSize,
  source: FlatPlateFastenerSource,
  head: FlatPlateHeadInput = { style: DEFAULT_SCREW_HEAD_STYLE },
): FlatPlateFasteners {
  const spec = resolveScrewHardware(screwSize);
  const holes: FlatPlateFastenerHole[] = (positions ?? []).map((p) => ({
    x: p.x,
    y: p.y,
    diameterMm: spec.plateDiameter,
  }));
  return {
    holes,
    source,
    recess: headRecessProfile(spec, head.style),
    ...(head.hidden ? { hidden: head.hidden } : {}),
  };
}
