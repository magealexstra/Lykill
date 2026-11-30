/**
 * flatEdits.partsUnderPcb.ts -- every part mounted on a PCB's underside, by its reach below the PCB: what the
 * flat half's under-PCB floor holds besides the switch box and the fasteners (`underPcbClearanceMinFor`,
 * `flatEdits.caseStack.ts`), and the collisions bar's line for a part whose model gives no height figure.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { isPcbBoardFile } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import type { LykillBoard } from '@/types/lykillBoard';
import type { SwitchType } from '@/types/keyboardTypes';
import { pcbCutsOf, underReachMm, type PcbCutParts } from '../../mountToWall/mountToWall.pcbCut';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';

/** A part mounted on the PCB's underside of `body`: its reach below the PCB's underside, mm, or, where its box or its
 * ports cannot be made, why (`missing`) and no reach. */
export interface PartUnderPcb {
  body: string;
  /** The part instance a `missing` line is about, so a click on the bar's line selects it; `null` on a part with a reach. */
  id: string | null;
  name: string;
  reachMm: number | null;
  missing: string | null;
}

/**
 * Every part mounted on a PCB's underside, by its reach below the PCB (mm), ONE RULE for the MCU and every PCB part:
 * each half's cuts (`pcbCutsOf`) of the parts on the underside (`portOnly`: the MCU on its bay, a PCB part at its seat,
 * as each stands there), each by `underReachMm`: its box (its outline offset by its declared clearance, the instance's
 * own where its `fit` moves it) or its ports' holes with the thin-wall floor under them, whichever reaches further. A
 * part whose box or ports cannot be made has no reach and names why (the collisions bar's line); nothing stands in for
 * it. Empty off a PCB board or with nothing on the underside.
 */
export function partsUnderPcbOf(
  board: LykillBoard | null | undefined,
  held: { parts: readonly PartInstance[]; partSeatsByBoard: PcbCutParts['partSeatsByBoard']; switchType: SwitchType },
): PartUnderPcb[] {
  if (!board || !isPcbBoardFile(board)) return [];
  // The parts on the underside alone, in the list's order (each MCU on its bay among them), so every cut and every
  // line below is an underside part's.
  const under = held.parts.filter((part) => part.mount === 'bottom');
  if (under.length === 0) return [];
  return board.topology.bodies.flatMap((body): PartUnderPcb[] => {
    const cuts = pcbCutsOf(board, body === 'right' ? 'right' : 'left', { parts: under, partSeatsByBoard: held.partSeatsByBoard }, true, held.switchType, 0);
    return [
      ...cuts.cuts.map((cut) => ({ body, id: null, name: cut.name, reachMm: underReachMm(cut), missing: null })),
      // A box or ports that cannot be made (the bay's hint, which names no part under the PCB, is not one); the part
      // is the line's own.
      ...cuts.failures.filter(({ message }) => message.includes('cannot be')).map(({ message, partId }) => ({
        body, id: partId ?? null, name: message.slice(0, message.indexOf(':')), reachMm: null, missing: message,
      })),
    ];
  });
}
