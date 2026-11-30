/**
 * keyboardStore.partSeat.actions -- the actions on the board's parts: the part selection; the list's adds, swaps (the
 * body, a wall or the faceplate, among them), removes and cuts (each one undo step); the instance's own numbers over its
 * part's declared ones (its box's clearance, its ports' profiles, Cut Through) and their reset, the figures, the cut and
 * Cut Through written for the selected half alone (`partFitScopeOf`); a move of a half's part and the reset to the
 * file's seat (the seat writes are `keyboardStore.partSeat.ts`'s).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SEAT_ENGINES, type PartHalves, type PartInstance, type PartSeatOverrides, type PartSeatState, type SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { LykillPartFitsByEngine, LykillPartSeat, LykillPartSeats } from '@/types/lykillBoard';
import { hasOneBody, mergedPartSeats, seatForHalf } from '@/components/viewport/mountToWall/mountToWall.seat';
import type { KeyboardState } from './types';
import { applyStackFloors } from './keyboardStore.floorClamps';
import { isPcbRef } from './selectionActions/selectionActions.pcb';
import { useBoardStore } from '@/stores/boardStore';
import { withBoardSeats, engineSeatsOf, withoutPartSeats } from './keyboardStore.partSeatMap';
import { selectedPartsOf } from './selectionActions/selectionActions.group';
import { partFlagWith } from '@/components/viewport/mountToWall/mountToWall.partFlags';
import { fitsWith } from '@/components/viewport/mountToWall/mountToWall.fit';
import { fileSeatOf, partFitScopeOf, partSeatsMoved, partSeatsReset, shownSeatEngine, withCutThrough } from './keyboardStore.partSeat';

export type PartSeatActions = Pick<PartSeatState, 'selectPart' | 'selectZone' | 'addPart' | 'replacePart' | 'removePart' | 'setPartCut' | 'setPartFit' | 'setPartCutThrough' | 'resetPartFit' | 'setPartSeat' | 'resetPartSeat'>;

/**
 * The project's seats of a part now standing on the half `kept` alone: that half's own seat, the one it was read at (its
 * own, else the shared seat as `seatForHalf` gives it, mirrored on the right), and a cleared entry for every other seat
 * the file holds, so the half reads no seat but its own. Empty when the part had no seat.
 */
function halfOwnSeats(file: LykillPartSeats | undefined, project: PartSeatOverrides | undefined, kept: 'left' | 'right'): PartSeatOverrides {
  const seat = seatForHalf(mergedPartSeats(file, project), kept, false);
  if (!seat) return {};
  const next: PartSeatOverrides = { [kept]: seat };
  for (const key of ['both', kept === 'left' ? 'right' : 'left'] as const) if (file?.[key]) next[key] = null;
  return next;
}

/** `part` with its fit figures `fits`, per engine (`undefined`: the declared ones, the field out). */
function withFit(part: PartInstance, fits: LykillPartFitsByEngine | undefined): PartInstance {
  const next = { ...part };
  delete next.fit;
  return fits ? { ...next, fit: fits } : next;
}

/** `part` set in the faceplate, or on a wall (the field out). */
function withBody(part: PartInstance, faceplate: boolean): PartInstance {
  const next = { ...part };
  delete next.faceplate;
  return faceplate ? { ...next, faceplate: true } : next;
}

/** `part` set in `socket` (`undefined`: the part's own, the field out). */
function withSocket(part: PartInstance, socket: PartInstance['socket']): PartInstance {
  const next = { ...part };
  delete next.socket;
  return socket ? { ...next, socket } : next;
}

export function createPartSeatActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
  writeEdit: (nextPartial: Partial<KeyboardState>) => void,
): PartSeatActions {
  // A write of the list holds the stack's floors in the same write (`applyStackFloors`), as `updateParams` does: a part
  // put on the PCB's underside raises the under-PCB clearance to its reach, so the case floor stands below it.
  const writeParts = (partial: Partial<KeyboardState>): void => {
    applyStackFloors(get(), partial);
    writeEdit(partial);
  };
  return {
    // A part is a member of the one selection: a plain click makes it the whole selection; `null` takes the parts out.
    selectPart: (part: SelectedPart | null) => set(part
      ? { selectedMembers: [{ id: part.id, side: part.side }], selectedKeyId: null, selectedZone: null, selectedFoot: null, selectedWristRest: null }
      : { selectedMembers: get().selectedMembers.filter((m) => typeof m === 'string' || isPcbRef(m)) }),
    // A mark is a member of the one selection too: a plain click makes it the whole selection; `null` takes the marks and
    // the items of a PCB's model out.
    selectZone: (zone) => set(zone
      ? { selectedZone: zone, selectedKeyId: null, selectedMembers: [{ pcb: 'mark', id: zone.id, kind: zone.kind, side: zone.side }], selectedFoot: null, selectedWristRest: null }
      : { selectedZone: null, selectedMembers: get().selectedMembers.filter((m) => !isPcbRef(m)) }),
    addPart: (part) => writeParts({ parts: [...get().parts, part] }),
    // A swap to another part leaves the numbers declared for the old one behind: its box and ports are not the new one's.
    // A move between a wall and the faceplate leaves the project's seats behind: a seat on a wall is no place in the
    // faceplate, nor the other way.
    replacePart: (id, next) => {
      const state = get();
      const boardId = useBoardStore.getState().activeBoardId;
      const before = state.parts.find((p) => p.id === id);
      const bodyMoved = !!before && (before.faceplate === true) !== (next.faceplate === true);
      writeParts({
        parts: state.parts.map((p) => {
          if (p.id !== id) return p;
          return withBody(withSocket({ ...(p.kind === next.kind && p.type === next.type ? p : withFit(p, undefined)), ...next }, next.socket), next.faceplate === true);
        }),
        ...(bodyMoved && boardId && SEAT_ENGINES.some((engine) => engineSeatsOf(state.partSeatsByBoard, boardId, engine)?.[id])
          ? { partSeatsByBoard: withoutPartSeats(state.partSeatsByBoard, boardId, id) } : {}),
      });
    },
    removePart: (id, half) => {
      const state = get();
      const part = state.parts.find((p) => p.id === id);
      if (!part) return;
      const { activeBoard, activeBoardId: boardId } = useBoardStore.getState();
      const board = activeBoard?.id === boardId ? activeBoard : null;
      const whole = half === 'both' || part.halves === half || hasOneBody(board?.topology.bodies);
      // A half the part is not on has nothing to take off.
      if (!whole && part.halves !== 'both') return;
      const kept = half === 'left' ? 'right' : 'left';
      let seats = state.partSeatsByBoard;
      for (const engine of SEAT_ENGINES) {
        if (!boardId) break;
        const project = engineSeatsOf(seats, boardId, engine)?.[id];
        const file = fileSeatOf(board, id, engine);
        if (project || (!whole && file)) seats = withBoardSeats(seats, boardId, engine, id, whole ? {} : halfOwnSeats(file, project, kept));
      }
      writeEdit({
        parts: whole ? state.parts.filter((p) => p.id !== id) : state.parts.map((p) => (p.id === id ? { ...p, halves: kept } : p)),
        ...(seats !== state.partSeatsByBoard ? { partSeatsByBoard: seats } : {}),
        ...(selectedPartsOf(state).some((p) => p.id === id)
          ? { selectedMembers: state.selectedMembers.filter((m) => typeof m === 'string' || m.id !== id || !(whole || m.side === half)) } : {}),
      });
    },
    // The cut, the fit and Cut Through are the selected half's (`partFitScopeOf`).
    setPartCut: (id, cut) => {
      const scope = partFitScopeOf(get(), id);
      writeEdit({ parts: get().parts.map((p) => (p.id === id ? { ...p, cut: partFlagWith(p.cut, scope, cut) } : p)) });
    },
    setPartFit: (id, fit) => {
      const scope = partFitScopeOf(get(), id);
      const engine = shownSeatEngine(get());
      writeEdit({ parts: get().parts.map((p) => (p.id === id ? withFit(p, fitsWith(p.fit, engine, scope, fit)) : p)) });
    },
    setPartCutThrough: (id, on) => {
      const scope = partFitScopeOf(get(), id);
      writeEdit({ parts: get().parts.map((p) => (p.id === id ? withCutThrough(p, partFlagWith(p.cutThrough, scope, on)) : p)) });
    },
    resetPartFit: (id) => {
      const scope = partFitScopeOf(get(), id);
      const engine = shownSeatEngine(get());
      writeEdit({
        parts: get().parts.map((p) => (p.id === id ? withCutThrough(withFit(p, fitsWith(p.fit, engine, scope, undefined)), partFlagWith(p.cutThrough, scope, false)) : p)),
      });
    },
    setPartSeat: (part: SelectedPart, seat: LykillPartSeat, halves: PartHalves) => {
      const state = get();
      const partSeatsByBoard = partSeatsMoved({ ...state, activeBorderSide: halves }, state.partSeatsByBoard, part, seat);
      if (partSeatsByBoard !== state.partSeatsByBoard) writeEdit({ partSeatsByBoard });
    },
    resetPartSeat: (part: SelectedPart) => {
      const state = get();
      const partSeatsByBoard = partSeatsReset(state, state.partSeatsByBoard, part);
      if (partSeatsByBoard !== state.partSeatsByBoard) writeEdit({ partSeatsByBoard });
    },
  };
}
