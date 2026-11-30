/**
 * AttachmentCard.copy -- the Attachment card's words: a keyboard's faceplate and baseplate each have theirs (the card's
 * info and what its Fine Tune says), a box its own (the plate and the walls are one thing there), and the notes every
 * place shares.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import { FASTENER_PLASTIC_MM } from '@/data/baseplateStack';
import type { AttachmentCopy } from './AttachmentCard.source';

const SIZE_NOTE = 'The size sets the bosses, holes and recesses, each boss the catalog\'s for the size; a larger screw can raise the wall thickness, the height and the PCB Margin minimums.';
const MAGNET_FITTING = 'Fitting magnets: stack each pair so they hold together, press one into the case\'s boss (a drop of glue in the chamber behind it), then push its partner into the baseplate\'s pocket from underneath with the face that touched the first one facing up. The baseplate\'s magnet is a light friction fit with no glue, pushed out from the top through the lip\'s opening. The model carries no polarity mark. A magnet taller than the baseplate stands its lip on a short column.';

/** A keyboard's two placements' words: the faceplate's and the baseplate's. */
export const KEYBOARD_COPY: Record<'plate' | 'base', AttachmentCopy> = {
  plate: {
    info: `How the faceplate is held to the case: screws, always, each into a heat-set insert. Its screw is its own; the baseplate's attachment is the Base tab's Attachment card, and the two are independent (screws here with magnets at the baseplate is the ordinary case). ${SIZE_NOTE}`,
    fineTune: 'The fit of the screw inserts is set on the Export tab, under Adjust Hardware Tolerance.',
  },
  base: {
    info: `How the baseplate is held to the case, by screws or magnets at every baseplate position. Its screw is its own; on a flat board the faceplate's attachment is the Plate tab's Attachment card. On a welled board the faceplate is the case top, and this card's screw is every case screw. ${SIZE_NOTE} ${MAGNET_FITTING}`,
    fineTune: 'The screw and magnet fit are set on the Export tab, under Adjust Hardware Tolerance.',
  },
};

export const TOP_HIDDEN_INFO = 'How the faceplate is screwed to the case. Top: each screw goes down through the plate into an insert in the case, its head in the plate\'s top. Hidden: the plate\'s top stays clean. Each insert sits in the plate\'s underside, and its screw comes up from the case\'s open bottom through a small ledge on the wall, a socket-head screw driven with a straight hex key, its head flat on the underside. To take the case apart: the baseplate off first (its screws, or pulled off its magnets), then the ledge screws. The screws stand further from the wall to leave the head and the key a straight run up, so the outline grows and the PCB Margin\'s minimum rises (M2: 8.4 mm). Flat boards only.';
export const PCB_MOUNT_INFO = `How the PCB is held. Faceplate: the PCB hangs from the faceplate. At each of the PCB's mounting holes the plate has a short column on its underside, down to the PCB's top, with a heat-set insert pressed up into it; a screw comes up from below through the PCB's own hole into the insert, its head under the PCB (the faceplate's screw, set on the Plate tab's Attachment card). Nothing stands under the PCB but the heads, so the case can be lower. To take the case apart: the baseplate off first, then the PCB's screws. The column needs the switch's own height between the plate's top and the PCB's top for the insert and ${FASTENER_PLASTIC_MM.toFixed(1)} mm of plate over it, so it fits MX switches and not Choc. Baseplate: the PCB stands on columns rising from the baseplate, screwed from above through the PCB with the baseplate's screw (the Base tab's Attachment card).`;

export const COUNT_INFO = 'The least fasteners the case takes, screws or magnets alike, one count for both halves. It starts at the number the generator places by itself and cannot go under it; raise it and each added fastener stands at the midpoint of the longest run of wall between two, never on a corner. Reset returns it to the generator\'s count. A welled board with more asked than its walls can hold names the shortfall in the collisions bar.';

/** A box's words: one screw size and one head recess for the whole box (the top, the front and the back into the corner
 * blocks, the baseplate up into them). */
export const BOX_COPY: AttachmentCopy = {
  info: 'How the box is held together: every face is screwed into a heat-set insert in the corner blocks, and the baseplate is screwed up into the lower blocks. One screw and one head recess for the whole box, set here on both the Walls tab and the Plate tab: the plate and the walls are one thing. The blocks, their inserts and the screw holes follow the screw size and are never placed by hand.',
  fineTune: 'The fit of the screw inserts is set on the Export tab, under Adjust Hardware Tolerance.',
};
