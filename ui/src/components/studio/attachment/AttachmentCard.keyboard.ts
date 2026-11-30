/**
 * AttachmentCard.keyboard -- the Attachment card's source on a keyboard: the faceplate's (`placement="plate"`) or the
 * baseplate's (`"base"`) attachment, read from and written to the keyboard store. A welled board's plate is the case
 * top, so its card is the Base tab's alone and its fasteners are not placed by hand (the walls' rule places them).
 *
 * What a place cannot have is left out of the source and the card does not draw it: the faceplate is screwed (no
 * magnets), the baseplate has no Top / Hidden, hidden faceplate screws show no head, a
 * board with no PCB has no PCB Mount, a welled board has no 3D positions.
 *
 * The count of fasteners is the one project field `fastenerMinCount`, read against what the rule places by itself (the
 * left half's, published by the build). The Reset returns every row to a new board's value, the count to the rule's
 * and the positions to their rule, on the halves the header names (the side rule: Left on a one-body board, the
 * header's edit scope otherwise); PCB Mount only on a PCB board.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { screwCountCeiling } from '@/components/viewport/shell/shellScrews';
import { SCREW_HARDWARE_SPECS } from '@/data/hardwareCatalog';
import { faceplateMountFit } from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import { isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import type { KeyboardState } from '@/types/keyboardTypes';
import type { BorderSide, FastenerSet } from '@/types/keyboardTypes.flatEdits';
import type { StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import { KEYBOARD_COPY } from './AttachmentCard.copy';
import type { AttachmentCount, AttachmentPcbMount, AttachmentSource } from './AttachmentCard.source';

export type AttachmentPlacement = 'plate' | 'base';

const FASTENER_SET: Record<AttachmentPlacement, FastenerSet> = { plate: 'faceplate', base: 'baseplate' };

/** The catalog's screw sizes, smallest first: the size slider's stops. */
const SCREW_SIZES = Object.keys(SCREW_HARDWARE_SPECS) as StandoffScrewSize[];

const POSITIONS_INFO: Record<AttachmentPlacement, string> = {
  plate: 'The screws the plate is fastened down with, and the bosses under them on the wall. With the editor on, press a screw dot in the viewport and drag: it slides along the wall at the distance the wall gives it, and stops where a switch socket is in the way, marked at the dot. The header\'s Left / Both / Right sets which halves a slide and the card\'s Reset reach; Both slides the same screw on both halves, mirrored. The baseplate\'s screws are placed on the Base tab and are drawn faint while this editor is on.',
  base: 'The screws the baseplate is fastened up with (or its magnets), and the bosses over them on the wall. By default they stand under the faceplate\'s screws, or beside them where the case is too short for two bosses in one column. With the editor on, press a dot in the viewport and drag: it slides along the foot of the wall and stops where a switch socket is in the way, marked at the dot. The header\'s Left / Both / Right sets which halves a slide and the card\'s Reset reach. The faceplate\'s screws are placed on the Plate tab and are drawn faint while this editor is on.',
};

/** Whether the board carries a PCB: the PCB Mount and the footprint card's PCB words are for one. */
export const selectIsPcbBuild = (s: Pick<KeyboardState, 'hardwareCategory' | 'useStandardPcb'>): boolean =>
  s.hardwareCategory === 'pcb' || s.useStandardPcb === true;

/** The card's fields, read once for either placement. */
const selectCard = (s: KeyboardState) => ({
  fastenerMode: s.fastenerMode,
  magnetSize: s.magnetSize,
  hiddenFaceplateScrews: s.hiddenFaceplateScrews === true,
  faceplateScrewSize: s.faceplateScrewSize,
  faceplateScrewHeadStyle: s.faceplateScrewHeadStyle,
  baseplateScrewSize: s.baseplateScrewSize,
  baseplateScrewHeadStyle: s.baseplateScrewHeadStyle,
  fastenerMinCount: s.fastenerMinCount,
  pcbMountDestination: s.pcbMountDestination,
  switchType: s.switchType,
  insertBoreToleranceMm: s.insertBoreToleranceMm,
  isPcbBuild: selectIsPcbBuild(s),
  isEditingFasteners: s.isEditingFasteners,
  fastenerEditTarget: s.fastenerEditTarget,
  activeBorderSide: s.activeBorderSide,
  setFastenerMode: s.setFastenerMode,
  setMagnetSize: s.setMagnetSize,
  setPcbMountDestination: s.setPcbMountDestination,
  setIsEditingFasteners: s.setIsEditingFasteners,
  resetFastenerPositions: s.resetFastenerPositions,
  updateParams: s.updateParams,
});

/** The keyboard's source for the faceplate's or the baseplate's Attachment card. */
export function useKeyboardAttachmentSource(placement: AttachmentPlacement): AttachmentSource {
  const s = useKeyboardStore(useShallow(selectCard));
  const engineBoard = useBoardStore((b) => b.activeBoard);
  const isSculpted = useKeyboardStore((st) => isSculptedEngineBoard(st, engineBoard));
  const singleBody = isSingleBodyBoard(engineBoard);
  // What the rule placed by itself on the left half, and the perimeter it was read on: null until the half is built.
  const screwCount = useGeometryStore((st) => (isSculpted ? st.sculptedScrewCountLeft : st.fastenerLayoutLeft?.screwCount ?? null));

  const set = FASTENER_SET[placement];
  const onPlate = placement === 'plate';
  // A welled board's bosses are placed by its walls' rule: its positions are not edited by hand.
  const positionsActive = s.isEditingFasteners && s.fastenerEditTarget === set && !isSculpted;
  const effectiveSide: BorderSide = singleBody ? 'left' : s.activeBorderSide;
  const faceplateMountBlocked = faceplateMountFit(s).reason;
  // The PCB's destination as built: the faceplate only where its stack holds the insert; the store keeps the choice.
  const pcbMount: AttachmentPcbMount | null = s.isPcbBuild
    ? {
      destination: s.pcbMountDestination === 'faceplate' && faceplateMountBlocked === null ? 'faceplate' : 'baseplate',
      faceplateBlocked: faceplateMountBlocked,
      select: s.setPcbMountDestination,
    }
    : null;
  const count: AttachmentCount | null = screwCount
    ? {
      value: Math.max(screwCount.ownCount, s.fastenerMinCount),
      floor: screwCount.ownCount,
      ceiling: screwCountCeiling(screwCount),
      select: (n) => s.updateParams({ fastenerMinCount: n <= screwCount.ownCount ? 0 : n }),
    }
    : null;

  const reset = (): void => {
    const d = INITIAL_KEYBOARD_STATE;
    const pcbMountReset = s.isPcbBuild ? { pcbMountDestination: d.pcbMountDestination } : {};
    s.updateParams(onPlate
      ? { hiddenFaceplateScrews: d.hiddenFaceplateScrews, faceplateScrewSize: d.faceplateScrewSize, faceplateScrewHeadStyle: d.faceplateScrewHeadStyle, fastenerMinCount: d.fastenerMinCount, ...pcbMountReset }
      : { fastenerMode: d.fastenerMode, baseplateScrewSize: d.baseplateScrewSize, baseplateScrewHeadStyle: d.baseplateScrewHeadStyle, magnetSize: d.magnetSize, fastenerMinCount: d.fastenerMinCount, ...pcbMountReset });
    if (!isSculpted) s.resetFastenerPositions(effectiveSide, set);
  };

  return {
    scope: placement,
    copy: KEYBOARD_COPY[placement],
    fastenerType: { value: onPlate ? 'screws' : s.fastenerMode, select: s.setFastenerMode, magnets: !onPlate },
    topHidden: onPlate ? { value: s.hiddenFaceplateScrews ? 'hidden' : 'top', select: (hidden) => s.updateParams({ hiddenFaceplateScrews: hidden }) } : null,
    screw: {
      size: onPlate ? s.faceplateScrewSize : s.baseplateScrewSize,
      sizes: SCREW_SIZES,
      declaredSize: onPlate ? INITIAL_KEYBOARD_STATE.faceplateScrewSize : INITIAL_KEYBOARD_STATE.baseplateScrewSize,
      selectSize: (size) => s.updateParams(onPlate ? { faceplateScrewSize: size } : { baseplateScrewSize: size }),
      headStyle: onPlate ? s.faceplateScrewHeadStyle : s.baseplateScrewHeadStyle,
      selectHeadStyle: (style) => s.updateParams(onPlate ? { faceplateScrewHeadStyle: style } : { baseplateScrewHeadStyle: style }),
      headOffered: !(onPlate && s.hiddenFaceplateScrews),
    },
    magnet: { size: s.magnetSize, declaredSize: INITIAL_KEYBOARD_STATE.magnetSize, select: s.setMagnetSize },
    pcbMount,
    count,
    positions: isSculpted ? null : { info: POSITIONS_INFO[placement], active: positionsActive, toggle: () => s.setIsEditingFasteners(!positionsActive, set) },
    reset,
  };
}
