/**
 * hardwareTolerance.inUse.ts -- the hardware the exported board cuts a tolerance for: each heat-set insert size whose
 * bore the case cuts, each magnet size whose seat it cuts, and whether it cuts a bump-on pocket. The Export tab's
 * tolerance sliders are these and no other.
 *
 * A flat board cuts the faceplate screw's insert (its wall bosses, or the plate's inserts with hidden screws), the
 * baseplate screw's (its wall bosses, with screws at the joint) and, where a PCB is rendered, the columns' (the
 * faceplate's screw where the PCB hangs from the faceplate, else the baseplate's); with magnets at the joint, the
 * magnet's seat. A welled board cuts the baseplate screw's insert in its bosses, or the magnet's seat with magnets; with
 * the flange it has no boss and cuts neither. While a craft is open the export is the craft's: a box cuts its screw's
 * insert in the corner blocks (the one slider is the same field every case build reads), a Panel cuts none. A board
 * with a baseplate and a mount leg on also cuts the leg's insert bore, which takes the tolerance of its size where it is
 * a case screw's size (the 1/4-20 and the larger metric inserts have no slider). A heat insert PART's hole is cut too
 * (a bored part's, in the plate, a wall or the base; a standing part's, in the baseplate), at its screw's bore.
 *
 * BUMP-ONS take the project's one cut wherever one stands: the baseplate's feet (at the screws, or placed; none on a
 * welled board held by its flange), the tenting ring's pads (a flat board with the wedge on), the wrist
 * rest's corners (the rest on, with its bump-ons) and a box's feet.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { pcbMountedToFaceplate } from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import { SCREW_HARDWARE_SPECS } from '@/data/hardwareCatalog';
import { partOptionOf, standsOnSurface } from '@/data/wallPartKinds';
import type { KeyboardState } from '@/types/keyboardTypes';
import type { MagnetHardwareSize, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import type { LykillSmid } from '@/types/lykillSmid';

/** An insert size the board cuts, and what it holds. */
interface InsertInUse {
  size: StandoffScrewSize;
  uses: string[];
}

export interface HardwareInUse {
  inserts: InsertInUse[];
  magnets: MagnetHardwareSize[];
  bumpons: boolean;
  /** An M3 insert hole is cut at the board's M3 insert length (the Export tab's choice): the case bosses, a plate insert, a
   * mount leg's, a box's corner blocks. A standing part's insert takes the length of its own card. */
  m3Length: boolean;
}

type InUseState = Pick<KeyboardState,
  'parts' | 'fastenerMode' | 'faceplateScrewSize' | 'baseplateScrewSize' | 'magnetSize' | 'hiddenFaceplateScrews'
  | 'pcbMountDestination' | 'switchType' | 'flangeEnabled' | 'mountLegEnabled' | 'mountLegInsert'
  | 'hasRubberFeet' | 'placedFeetLeft' | 'placedFeetRight' | 'showTentingWedge' | 'wristRestEnabled' | 'wristRestRubberFeet'>;

/** The inserts, magnets and bump-ons `s` cuts on a welled (`sculpted`) or flat board, a PCB rendered or not, or the
 * open `craft` cuts; inserts in catalog order, one entry per size. */
export function hardwareInUse(s: InUseState, board: { sculpted: boolean; pcbRendered: boolean }, craft: LykillSmid | null): HardwareInUse {
  if (craft !== null) {
    const box = craft.kind === 'box';
    return { inserts: box ? [{ size: craft.screwSize, uses: ['the corner blocks'] }] : [], magnets: [], bumpons: box, m3Length: box && craft.screwSize === 'M3' };
  }
  const baseplateFeet = !(board.sculpted && s.flangeEnabled) && (s.hasRubberFeet || s.placedFeetLeft.length > 0 || s.placedFeetRight.length > 0);
  const ringPads = !board.sculpted && s.showTentingWedge;
  const bumpons = baseplateFeet || ringPads || (s.wristRestEnabled && s.wristRestRubberFeet);
  const magnets = s.fastenerMode === 'magnets' ? [s.magnetSize] : [];
  // Each insert hole the board cuts: its size, what cuts it, and whether it reads the board's M3 length (a standing
  // part's insert takes the length of its own card).
  const uses: Array<[StandoffScrewSize, string, boolean]> = s.parts.flatMap((part): Array<[StandoffScrewSize, string, boolean]> => {
    const screw = partOptionOf(part)?.insertScrew;
    if (screw === undefined) return [];
    return standsOnSurface(part) ? [[screw, "a standing part's insert hole", false]] : [[screw, "a plate insert's hole", true]];
  });
  if (board.sculpted) {
    if (!s.flangeEnabled && s.fastenerMode === 'screws') uses.push([s.baseplateScrewSize, 'the case bosses', true]);
  } else {
    uses.push([s.faceplateScrewSize, s.hiddenFaceplateScrews ? "the plate's inserts" : "the faceplate's bosses", true]);
    if (s.fastenerMode === 'screws') uses.push([s.baseplateScrewSize, "the baseplate's bosses", true]);
    if (board.pcbRendered) uses.push([pcbMountedToFaceplate(s) ? s.faceplateScrewSize : s.baseplateScrewSize, 'the PCB columns', true]);
  }
  const sizes = Object.keys(SCREW_HARDWARE_SPECS) as StandoffScrewSize[];
  const mountSize = sizes.find((size) => size === s.mountLegInsert);
  if (s.mountLegEnabled && mountSize !== undefined && !(board.sculpted && s.flangeEnabled)) uses.push([mountSize, "the mount leg's insert", true]);
  const inserts = sizes
    .map((size) => ({ size, uses: uses.filter(([u]) => u === size).map(([, what]) => what) }))
    .filter((entry) => entry.uses.length > 0);
  return { inserts, magnets, bumpons, m3Length: uses.some(([size, , readsLength]) => size === 'M3' && readsLength) };
}
