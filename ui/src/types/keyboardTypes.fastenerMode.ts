/**
 * keyboardTypes.fastenerMode.ts -- the two joints' store fields. The baseplate joint: screws or magnets, its screw
 * and head style, the joint's magnet. The faceplate joint: its own screw and head style, top
 * or hidden. Each joint's screw sizes the bosses, holes and recesses of
 * its own plate. The rule's numbers are the catalog's (`data/hardwareCatalog.ts`). The hardware tolerances, per insert
 * and magnet size, are the Export tab's.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** How the baseplate is held to the case: screws into heat-set inserts, or a magnet pair at every
 * baseplate screw position. The faceplate is screwed either way. */
export type FastenerMode = 'screws' | 'magnets';

export interface FastenerModeState {
  /** The baseplate's Fastener Type (the Base tab's Attachment card). */
  fastenerMode: FastenerMode;
  /** The faceplate joint's screw: the faceplate's holes and head recesses, its wall bosses (or
   * the hidden screws' stadiums and plate inserts), and the PCB's columns in the plate (the faceplate mount). */
  faceplateScrewSize: StandoffScrewSize;
  /** How the faceplate's screw heads sit in its top. */
  faceplateScrewHeadStyle: ScrewHeadStyle;
  /** The baseplate joint's screw: the baseplate's holes and recesses, its wall bosses, the ridge
   * keys and the PCB's columns on the baseplate (the baseplate mount); on a sculpted board every case screw. */
  baseplateScrewSize: StandoffScrewSize;
  /** How the baseplate's screw heads sit in its underside. */
  baseplateScrewHeadStyle: ScrewHeadStyle;
  /** The joint's magnet in magnets mode (`MAGNET_HARDWARE_SPECS`). */
  magnetSize: MagnetHardwareSize;
  /** The Export tab's insert bore tolerances, per screw size, and the M3 insert's length (`data/hardwareCatalog.ts`);
   * unset or a size absent: 0, and the length the card's. */
  insertBoreToleranceMm?: InsertBoreTolerances;
  /** The Export tab's magnet seat tolerances, per magnet size; unset or a size absent: 0. */
  magnetSeatToleranceMm?: MagnetSeatTolerances;
  /** Flat boards: the faceplate's screws hidden (false: top screws). The screw comes up from the
   * open bottom through a stadium on the wall into an insert in the plate's underside; with either Fastener Type. */
  hiddenFaceplateScrews: boolean;
  /** The least screws the case takes, one count for both halves (the Attachment card's Fasteners): 0 asks nothing and the
   * screw rule's own count stands; a count over it adds screws at the midpoint of the longest run. */
  fastenerMinCount: number;
  setFastenerMode: (mode: FastenerMode) => void;
  setMagnetSize: (size: MagnetHardwareSize) => void;
  setInsertBoreTolerance: (screwSize: StandoffScrewSize, toleranceMm: number) => void;
  /** The M3 insert's length for the board's holes (`InsertBoreTolerances.m3InsertLengthMm`). */
  setM3InsertLength: (lengthMm: M3InsertLengthMm) => void;
  setMagnetSeatTolerance: (size: MagnetHardwareSize, toleranceMm: number) => void;
}

/** A magnet's size, diameter by thickness in mm (`MAGNET_HARDWARE_SPECS`, `data/hardwareCatalog.ts`). */
export type MagnetHardwareSize = '4x2' | '6x2' | '6x3' | '8x2' | '8x3';

// No verified manufacturer standard exists for M1.4 and M1.6 (`data/hardwareCatalog.ts`, confidence 'estimated'):
// they are fine-tune sizes, not presets with the confidence of M2, M2.5 and M3.
export type StandoffScrewSize = 'M1.4' | 'M1.6' | 'M2' | 'M2.5' | 'M3';

/** The lengths the M3 heat-set insert comes in, mm: each is cut over the card's melt chamber. */
export type M3InsertLengthMm = 3 | 4 | 5;

/** The Export tab's insert hardware figures: per screw size, the signed mm the user adds to the heat-set insert's pilot
 * bore diameter; and, for M3 alone, the length of the insert the board cuts its holes for (`m3InsertLengthMm`, one for the
 * board; absent: the card's). */
export type InsertBoreTolerances = Partial<Record<StandoffScrewSize, number>> & { m3InsertLengthMm?: M3InsertLengthMm };

/** Per magnet size, the signed mm the user adds to the magnet seat's diameter. */
export type MagnetSeatTolerances = Partial<Record<MagnetHardwareSize, number>>;

/** How a case screw's head sits in the panel it passes through: a flat-bottomed
 * recess for a socket-head cap screw, or a conical countersink for a flat head. One per plate. */
export type ScrewHeadStyle = 'counterbored' | 'countersunk';
