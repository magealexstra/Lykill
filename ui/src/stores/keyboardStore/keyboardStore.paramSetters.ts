/**
 * keyboardStore.paramSetters -- the hardware and case parameter setters of the keyboard store: each clamps
 * its own range and writes through `updateParams`. It does not import the store (`index.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from './types';
import { wallThicknessMinFor } from '@/components/viewport/flat/flatEdits/flatEdits.fasteners';
import type { PcbMountDestination, FastenerMode } from '@/types/keyboardTypes';
import { HARDWARE_TOLERANCE_RANGE_MM } from '@/data/hardwareCatalog';
import {
  underPcbClearanceMaxFor,
  underPcbClearanceMinFor,
} from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import { resolveLoadedBoard } from './keyboardStore.offPcbSwitches';
import { selectIsPcbRendered } from './keyboardStore.pcbMode';
import { partsUnderPcbOf } from '@/components/viewport/flat/flatEdits/flatEdits.partsUnderPcb';
import type { M3InsertLengthMm, MagnetHardwareSize, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';

type ParamSetterActions = Pick<KeyboardState,
  | 'setWallThicknessMm'
  | 'setUnderPcbClearanceMm'
  | 'setPcbMountDestination'
  | 'setFastenerMode' | 'setMagnetSize' | 'setInsertBoreTolerance' | 'setM3InsertLength' | 'setMagnetSeatTolerance'>;

const clampTolerance = (mm: number): number =>
  Math.max(HARDWARE_TOLERANCE_RANGE_MM.min, Math.min(HARDWARE_TOLERANCE_RANGE_MM.max, mm));

/** The hardware and case parameter setters: each clamps its own range, then writes through `updateParams`. */
export function createParamSetterActions(get: () => KeyboardState): ParamSetterActions {
  return {
    // Never under the chosen screw's wall floor (`wallThicknessMinFor`); `updateParams`
    // clamps the same way.
    setWallThicknessMm: (thicknessMm: number) => {
      const val = Math.max(wallThicknessMinFor({ ...get(), baseplateFastenerMode: get().fastenerMode }), Math.min(10.0, thicknessMm));
      get().updateParams({ wallThicknessMm: val });
    },
    // Never under the wall-height floor of the chosen screw (`underPcbClearanceMinFor`);
    // `updateParams` clamps the same way.
    setUnderPcbClearanceMm: (clearanceMm: number) => {
      const floor = underPcbClearanceMinFor({
        ...get(), baseplateFastenerMode: get().fastenerMode, hasPcb: selectIsPcbRendered(get()), partsUnderPcb: partsUnderPcbOf(resolveLoadedBoard(), get()),
      });
      get().updateParams({ underPcbClearanceMm: Math.max(floor, Math.min(underPcbClearanceMaxFor(floor), clearanceMm)) });
    },
    setPcbMountDestination: (destination: PcbMountDestination) => get().updateParams({ pcbMountDestination: destination }),
    // The baseplate joint.
    setFastenerMode: (mode: FastenerMode) => get().updateParams({ fastenerMode: mode === 'magnets' ? 'magnets' : 'screws' }),
    setMagnetSize: (size: MagnetHardwareSize) => get().updateParams({ magnetSize: size }),
    // The Export tab's hardware tolerances, one size each, in the catalog's slider range (`HARDWARE_TOLERANCE_RANGE_MM`).
    setInsertBoreTolerance: (screwSize: StandoffScrewSize, toleranceMm: number) => get().updateParams({
      insertBoreToleranceMm: { ...get().insertBoreToleranceMm, [screwSize]: clampTolerance(toleranceMm) },
    }),
    // `updateParams` holds the flat case to the floors the new length sets (`caseHeldOnInsertWrite`).
    setM3InsertLength: (lengthMm: M3InsertLengthMm) => get().updateParams({
      insertBoreToleranceMm: { ...get().insertBoreToleranceMm, m3InsertLengthMm: lengthMm },
    }),
    setMagnetSeatTolerance: (size: MagnetHardwareSize, toleranceMm: number) => get().updateParams({
      magnetSeatToleranceMm: { ...get().magnetSeatToleranceMm, [size]: clampTolerance(toleranceMm) },
    }),
  };
}
