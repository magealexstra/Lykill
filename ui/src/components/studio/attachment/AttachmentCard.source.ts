/**
 * AttachmentCard.source -- the seam of the Attachment card: everything the card draws and acts on, supplied by the
 * place that holds the plate. The card (`AttachmentCard.tsx`) is the one view; a keyboard's plate or baseplate is read
 * from the keyboard store (`AttachmentCard.keyboard.ts`), a box's from the open craft's file (`studio/craft/
 * craftAttachmentSource.ts`). A feature the place cannot have is `null` or absent in its source, and the card does not
 * draw it: nothing is greyed.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { PcbMountDestination } from '@/types/keyboardTypes';
import type { FastenerMode, MagnetHardwareSize, ScrewHeadStyle, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';

/** The popovers' words, one set per place the card stands in. */
export interface AttachmentCopy {
  /** The card's own. */
  info: string;
  /** What the Fine Tune section's info says: where the fit of this place's hardware is set. */
  fineTune: string;
}

/** The PCB Mount choice, on a board with a PCB: the PCB's destination, with the faceplate where its stack cannot hold the
 * insert named in `faceplateBlocked` (then the choice is the baseplate alone). */
export interface AttachmentPcbMount {
  destination: PcbMountDestination;
  faceplateBlocked: string | null;
  select: (destination: PcbMountDestination) => void;
}

/** The count of fasteners, screws or magnets alike: what the rule places by itself is the floor and the declared value,
 * the ceiling is what the wall can hold; `value` is the count in effect. */
export interface AttachmentCount {
  value: number;
  floor: number;
  ceiling: number;
  /** Asks `count` fasteners at least; a count at or under the floor asks nothing. */
  select: (count: number) => void;
}

export interface AttachmentSource {
  /** Which place the card stands in. */
  scope: 'plate' | 'base' | 'box';
  copy: AttachmentCopy;
  /** The "n Attachment Points" readout, where the place has no count to set (a box's corner blocks). */
  pointCount?: number;
  /** The Fastener Type: `magnets` is whether the place may hold with magnets; the faceplate and a box are screwed. */
  fastenerType: { value: FastenerMode; select: (mode: FastenerMode) => void; magnets: boolean };
  /** The faceplate's Top / Hidden; `null` where the place has none. */
  topHidden: { value: 'top' | 'hidden'; select: (hidden: boolean) => void } | null;
  screw: {
    size: StandoffScrewSize;
    /** The sizes the place offers, smallest first: the stops of the size slider. */
    sizes: readonly StandoffScrewSize[];
    /** A new board's size: the slider's mark. */
    declaredSize: StandoffScrewSize;
    selectSize: (size: StandoffScrewSize) => void;
    headStyle: ScrewHeadStyle;
    selectHeadStyle: (style: ScrewHeadStyle) => void;
    /** Whether the screws' heads show: hidden faceplate screws sit flat on the underside, with no head style. */
    headOffered: boolean;
  };
  magnet: { size: MagnetHardwareSize; declaredSize: MagnetHardwareSize; select: (size: MagnetHardwareSize) => void };
  pcbMount: AttachmentPcbMount | null;
  /** The count of fasteners; `null` where the joinery fixes them or the rule has not placed them yet. */
  count: AttachmentCount | null;
  /** The 3D positions editor's toggle; `null` where the fasteners are not placed by hand. */
  positions: { info: string; active: boolean; toggle: () => void } | null;
  /** The card's Reset: every row it draws back to the declared values. */
  reset: () => void;
}
