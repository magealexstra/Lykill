/**
 * useEnclosureGeometries.settings.hook -- the half's settings stage: the store reads and the per-joint screw
 * choices every later stage of the flat case's build reads.
 */
import { useMemo } from 'react';
import { magnetJointFor, resolveScrewHardware } from '@/data/hardwareCatalog';
import { headRecessProfile } from '../../shell/shellHeadRecess';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { flatEditsGridDotCount } from '../../flat/flatEdits/flatEdits.outline';
import { pcbMountedToFaceplate } from '../../flat/flatEdits/flatEdits.caseStack';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import { resolvePcbColumnDatum } from './useEnclosureGeometries.pcbColumns';

export type HalfSettings = ReturnType<typeof useHalfSettings>;

export function useHalfSettings(props: UseEnclosureGeometriesProps) {
  const {
    side, boardMetadata, switchType, faceplateScrewSize, baseplateScrewSize,
    pcbMountDestination: storedPcbMountDestination, isPcbRendered, faceplateScrewHeadStyle, baseplateScrewHeadStyle,
    fastenerMode, magnetSize, insertBoreToleranceMm, magnetSeatToleranceMm,
  } = props;

  // The rim between a socket collar and the wall's inner face, one of the exactly three inputs to the derived
  // outline (wall thickness, rim, PCB margin). Read straight off the store, like the edits below; the other two
  // are props.
  const plateRimMm = useKeyboardStore((st) => st.plateRimMm);
  // How the screws clear the sockets (the outline grows, or the wall bumps).
  const screwPerimeterMode = useKeyboardStore((st) => st.screwPerimeterMode);
  // The faceplate's screws hidden (stadiums in the case, inserts in the plate's underside).
  const hiddenFaceplateScrews = useKeyboardStore((st) => st.hiddenFaceplateScrews);
  // The least screws the user asks for: the screw rule adds past its own count.
  const fastenerMinCount = useKeyboardStore((st) => st.fastenerMinCount);

  // A screw and head style per joint. The faceplate's sizes the plate's holes, recesses and PCB columns and its
  // bosses; the baseplate's its holes and bosses, its recess (whose mouth the feet keep off) and the head's
  // diameter where its holes stand (the head rule, `baseplateHoleInsetMm`).
  const faceScrewSize = faceplateScrewSize;
  const faceHeadStyle = faceplateScrewHeadStyle;
  const baseScrewSize = baseplateScrewSize;
  const baseHeadStyle = baseplateScrewHeadStyle;
  const headRecess = useMemo(() => headRecessProfile(resolveScrewHardware(baseScrewSize), baseHeadStyle), [baseScrewSize, baseHeadStyle]);
  // The mount as built, the faceplate only where the switch's stack holds the insert.
  const pcbMountDestination = pcbMountedToFaceplate({ pcbMountDestination: storedPcbMountDestination, switchType, faceplateScrewSize: faceScrewSize, insertBoreToleranceMm })
    ? 'faceplate' as const : 'baseplate' as const;
  // The baseplate joint's magnet in magnets mode, `null` with screws.
  const magnetJoint = useMemo(() => magnetJointFor(fastenerMode, magnetSize, magnetSeatToleranceMm), [fastenerMode, magnetSize, magnetSeatToleranceMm]);

  // This half's plate-outline dot edits, offsets from the derived outline (`flat/flatEdits`), persisted and in the
  // undo snapshot; the dot count is their grid (0 unedited).
  const storedPlateLoopEdits = useKeyboardStore((st) => (side === 'right' ? st.plateLoopEditsRight : st.plateLoopEditsLeft));
  const borderDotCount = useKeyboardStore((st) => flatEditsGridDotCount(st, side));
  // The walls' bottom-loop dot edits, the same record on the plate outline carried down by the draft
  // (`flatEdits.wallBottom.ts`, applied inside `buildSideEnclosure`).
  const storedWallBottomEdits = useKeyboardStore((st) => (side === 'right' ? st.wallBottomEditsRight : st.wallBottomEditsLeft));

  // Which socket GLB the plate's bodies are: the board's socket variant and this side's LED orientation pick the
  // same asset `SocketModelLoader` draws per key.
  const ledOrientation = useKeyboardStore((st) => st.ledOrientation);

  // PCB standoff columns exist only when a PCB is rendered (`selectIsPcbRendered`, read once in
  // `CaseMeshRenderer`), and end at the rendered PCB datum -- the same `resolveRenderedPcbDatum`
  // `RealisticPCBSubstrate` mounts the PCB mesh with.
  const pcbColumnDatum = useMemo(
    () => resolvePcbColumnDatum(isPcbRendered, boardMetadata, side, switchType),
    [isPcbRendered, boardMetadata, side, switchType]
  );

  return {
    plateRimMm, screwPerimeterMode, hiddenFaceplateScrews, fastenerMinCount,
    faceScrewSize, faceHeadStyle, baseScrewSize, baseHeadStyle, headRecess, pcbMountDestination, magnetJoint, insertBoreToleranceMm,
    storedPlateLoopEdits, borderDotCount, storedWallBottomEdits, ledOrientation, pcbColumnDatum,
  };
}
