/**
 * useEnclosureGeometries.plateDatums.hook -- the plate's own Z extents stage: the slab depth, the rim thickness and the wall's faceplate ring datums with them.
 */
import { useMemo } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { resolveFlatPlateRimMm } from '../../flat/flatPlate';
import { socketPlateHeightMmOf } from '@/data/switchGeometry';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';

export type HalfPlateDatums = ReturnType<typeof useHalfPlateDatums>;

export function useHalfPlateDatums(props: UseEnclosureGeometriesProps, socketMountZ: number) {
  const { useStandardPcb, switchType, socketVariant } = props;

  // The plate's own Z extents, and the wall's faceplate ring datums with them.
  // Top face at the collar datum, bottom one slab depth below it: the slab depth is the socket's own plate height
  // (`socketPlateHeightMmOf`: its band height, 4.70 mm on the MX `mx` socket), with a PCB as without,
  // the top left level. PCB mode is the
  // canonical `useStandardPcb`, the same flag `socketMountZ` and `resolveFlatWallTopZ` read.
  const plateHeightMm = useMemo(
    () => socketPlateHeightMmOf(socketVariant, switchType),
    [socketVariant, switchType]
  );
  const slabDepthMm = plateHeightMm;
  // With no PCB the plate's edge is the rim thickness, flat, resting on
  // the wall's top; the wall keeps its shape and its height and its top (`ringZBot`, `resolveFlatWallTopZ`) goes
  // down by the extra. With a PCB the rim is the zone and the stored value is ignored.
  const storedRimThicknessMm = useKeyboardStore((st) => st.rimThicknessMm);
  // The plate's outer top edge profile (`flat/flatPlate/flatPlate.edge.ts`).
  const plateEdgeStyle = useKeyboardStore((st) => st.plateEdgeStyle);
  const rimThicknessMm = useMemo(
    () => resolveFlatPlateRimMm({
      plateHeightMm, hasPcb: useStandardPcb, storedRimMm: storedRimThicknessMm,
    }),
    [plateHeightMm, useStandardPcb, storedRimThicknessMm]
  );
  const faceplateZDatums = useMemo(
    () => ({ ringZTop: socketMountZ, ringZBot: socketMountZ - rimThicknessMm }),
    [socketMountZ, rimThicknessMm]
  );

  return { slabDepthMm, storedRimThicknessMm, plateEdgeStyle, rimThicknessMm, faceplateZDatums };
}
