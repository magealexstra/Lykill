/**
 * partPicker.footprint -- A PART ON A FOOTPRINT through the picker. The mark selected in the viewport
 * (`selectedZone`, drawn by `pcbZones.view.tsx`) is the place the picker's Add and Apply put a part: Add writes the
 * zone's njosn id as the new instance's `footprint`, so it stands at that footprint's record on each half the halves
 * selector names (Both: the matching footprint of the other half, the same id); the seats read it
 * (`mountToWall.pcbSeat.ts` for a PCB part, `mcuBayPoseOf` for an MCU: the footprint or mark is its bay, whether the file
 * lists a bay there or not). The Mount toggle starts on the face the designer drew the footprint on, never locked.
 *
 * ONE PART PER FACE: a footprint holds one part on the PCB's top and one on its underside, on each half. What stands
 * there is read from the seats themselves: an MCU on the footprint it stands on (`mcuFootprintOn`), a PCB part on the
 * footprint its seat stands on (`PcbPartSeat.footprint`). Add onto a face already held is refused with the reason;
 * Apply with the zone selected puts the part tapped in the place of the one on that face. An MCU added with no zone
 * selected goes to the half's first bay, the file's, else the outline's middle, and the same rule holds there.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { bayOf, isPcbBoardFile, mcuFootprintOn, mcuStandOf, partOnBody } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { isPcbPartOption, partNameOn } from '@/data/wallPartKinds';
import type { LykillBoard } from '@/types/lykillBoard';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { usePcbZones } from '../pcb/pcbZones.hooks';
import { footprintRecordOf, pcbPartSeatsOf } from '../mountToWall/mountToWall.pcbSeat';
import { PCB_SEAT_ENGINE } from '../mountToWall/mountToWall.seat';
import type { PartHalves, PartInstance, PartMount } from '@/types/keyboardTypes.partSeat';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import type { LykillSide } from '@/types/lykillBoard.side';
import type { WallPickerPart } from './partPicker.wallParts.types';

/** The mark selected in the viewport, as the picker reads it: its njosn id, the name the zone has ("TRRS J2"), its half
 * and the face the designer drew it on. */
interface FootprintTarget {
  id: string;
  name: string;
  side: LykillSide;
  face: 'front' | 'back';
}

/** The mark selected in the viewport (a footprint, a mounting hole or a mark the user made; no key selected); `null` with none. */
export function useFootprintTarget(): FootprintTarget | null {
  const zone = useKeyboardStore((s) => (s.selectedKeyId ? null : s.selectedZone));
  const zones = usePcbZones(zone?.side ?? 'left');
  return useMemo(() => {
    const found = zone ? zones.find((z) => z.id === zone.id) : undefined;
    return zone && found ? { id: zone.id, name: found.name, side: zone.side, face: found.face } : null;
  }, [zone, zones]);
}

/** The face of the PCB the designer drew `target` on, as a mount. */
export const drawnMountOf = (target: FootprintTarget): PartMount => (target.face === 'back' ? 'bottom' : 'top');

/** The bodies the halves `halves` name on `board`: a one-body board's one. */
function bodiesOf(board: LykillBoard, halves: PartHalves): LykillSide[] {
  const bodies = board.topology.bodies;
  return bodies.includes('left') && bodies.includes('right') ? (halves === 'both' ? ['left', 'right'] : [halves]) : [...bodies];
}

/** The part of `parts` standing on the footprint `footprint` of `body`'s half on its `mount` face (`exceptId` left
 * out); `null` where none does. */
function occupantOf(
  board: LykillBoard, parts: readonly PartInstance[], body: LykillSide, footprint: string, mount: PartMount, exceptId: string | null,
): PartInstance | null {
  const k = useKeyboardStore.getState();
  const others = parts.filter((p) => p.id !== exceptId && p.mount === mount);
  const mcu = others.find((p) => p.kind === 'mcu' && partOnBody(board, 'mcu', p, body) && mcuFootprintOn(board, body, p) === footprint);
  if (mcu) return mcu;
  const side = body === 'right' ? 'right' : 'left';
  return pcbPartSeatsOf(board, side, others, engineSeatsOf(k.partSeatsByBoard, board.id, PCB_SEAT_ENGINE), k.switchType).find((s) => s.footprint === footprint)?.part ?? null;
}

/** The parts standing on `target` on its own half: the one on its top face and the one on its underside. */
export function occupantsOf(board: LykillBoard | null, parts: readonly PartInstance[], target: FootprintTarget | null): Record<PartMount, PartInstance | null> {
  if (!board || !target) return { top: null, bottom: null };
  return { top: occupantOf(board, parts, target.side, target.id, 'top', null), bottom: occupantOf(board, parts, target.side, target.id, 'bottom', null) };
}

/** The part Apply edits with `target` selected: the one on the face `mount` names (the toggle's pick), else the only
 * one standing there, else the one on the face the footprint is drawn on; `null` where none stands there. */
export function footprintReplaceOf(occupants: Record<PartMount, PartInstance | null>, target: FootprintTarget, mount: PartMount | null): PartInstance | null {
  if (mount) return occupants[mount];
  if (!occupants.top || !occupants.bottom) return occupants.top ?? occupants.bottom;
  return occupants[drawnMountOf(target)];
}

/**
 * Why `part`, on `halves` and the `mount` face, cannot stand where it would go, or `null` where it can: on the footprint
 * `footprint` (the zone selected), or an MCU with none on each half's first bay. Only an MCU or a part soldered on the
 * PCB stands on a footprint; each half named must have a record or a plan there; and its face on that half must hold no
 * other part (`replacing`, the instance Apply edits, aside). Off a PCB board, and for a PCB part with no footprint (it
 * takes the first record free), nothing is refused here.
 */
export function footprintRefusal(
  board: LykillBoard | null, parts: readonly PartInstance[], part: WallPickerPart, halves: PartHalves, mount: PartMount,
  footprint: string | null, replacing: PartInstance | null,
): string | null {
  if (!board || !isPcbBoardFile(board) || part.kind === 'pcbEncoder') return null;
  const mcu = part.kind === 'mcu';
  if (!mcu && !isPcbPartOption(part.kind, part.option)) {
    return footprint ? `Only an MCU or a part soldered on the PCB stands on a footprint; ${part.name} stands on a mount` : null;
  }
  if (!mcu && !footprint) return null;
  for (const body of bodiesOf(board, halves)) {
    const at = footprint ?? bayOf(board, body, undefined)?.njosn;
    if (!at) return null;
    const record = mcu ? mcuStandOf(board, body, at) : footprintRecordOf(board, body, at);
    if (!record) return `The ${body} half has no record or plan on ${at}: nothing can stand there`;
    const held = occupantOf(board, parts, body, at, mount, replacing?.id ?? null);
    if (held) {
      const face = mount === 'bottom' ? 'underside' : 'top face';
      return `The ${body} half's ${at} already holds the ${partNameOn(parts, held.id, body)} on its ${face}: one part a face; select it and use Apply, or choose the other face`;
    }
  }
  return null;
}
