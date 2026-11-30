/**
 * useEnclosureGeometries.perimeter.hook -- the flat half's PCB perimeter stage: the PCB boundary and its contour, the
 * switch's base and the plate's top, and the encoder records.
 */
import { useMemo } from 'react';
import { resolvePlateTopDatumZ, resolveSwitchSocketSharedDatumZ } from '../../shell/socketSolid';
import { extractPcbBoundary, withBuiltHoles } from '../../enclosure';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { usePcbEncoderNodes } from '../../mountToWall/mountToWall.encoder';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';

export type HalfPerimeter = ReturnType<typeof useHalfPerimeter>;

export function useHalfPerimeter(props: UseEnclosureGeometriesProps) {
  const {
    nodes, side, useStandardPcb, boardMetadata, switchType, socketVariant, plateZDelta,
  } = props;

  // Only a PCB board has an outline (the loader sets it from the board's njosn): its flat case follows it, grown by
  // the PCB Margin and joined with the sockets. Every other board has none, and its outline is the sockets' collars.
  const pcbOutline = useMemo(() => {
    return extractPcbBoundary({ side, boardMetadata });
  }, [side, boardMetadata]);

  // The holes the user set not built (kept by the body the zones name: the half itself, or `center` on a one-body board)
  // are cut from the boundary here, and the holes the user added joined to it, in a step of their own: the contour
  // keeps its identity, so only the stages that read the holes see the change.
  const body = boardMetadata?.topology.bodies.includes(side) ? side : 'center';
  const unbuiltHoles = useKeyboardStore((s) => (boardMetadata ? s.unbuiltHolesByBoard[boardMetadata.id]?.[body] : undefined));
  const addedHoles = useKeyboardStore((s) => (boardMetadata ? s.addedHolesByBoard[boardMetadata.id]?.[body] : undefined));
  const pcbBoundary = useMemo(() => withBuiltHoles(pcbOutline, unbuiltHoles, addedHoles), [pcbOutline, unbuiltHoles, addedHoles]);

  // Two datums, one function each (shell/socketSolid/socketSolid.criticalPoints.ts):
  // - `switchBaseZ`, the switch's base (`resolveSwitchSocketSharedDatumZ`, the offset the switch GLB is drawn at,
  //   `switchZOffset` in keyModels.switchAndKeycap.tsx): the sockets are made from their keys at it, each standing its
  //   own seat under it. 0 in Custom Flat mode, the switch's `glbModelOriginOffsetZMm` in PCB mode;
  // - `socketMountZ`, the plate's top: the board socket's top face (`resolvePlateTopDatumZ`, the switch's base less the
  //   board socket's seat), which the slab, the rim, the walls and the fasteners are built to.
  // `plateZDelta` (Setup > Plate tab "Plate Z Offset" slider) is additive on both.
  const switchBaseZ = useMemo(() => {
    return resolveSwitchSocketSharedDatumZ(useStandardPcb, switchType, plateZDelta ?? 0);
  }, [useStandardPcb, switchType, plateZDelta]);
  const socketMountZ = useMemo(() => {
    return resolvePlateTopDatumZ(useStandardPcb, switchType, socketVariant, plateZDelta ?? 0);
  }, [useStandardPcb, switchType, socketVariant, plateZDelta]);

  // The PCB contour in this half's frame. `centeredContour2D` is already in solver world coordinates:
  // extractPcbBoundary reads it directly from geometry.contours[side], which the ingestor pre-mirrors
  // per body. No runtime mirroring or centroid alignment happens here or in the extractor.
  const alignedPcbContour = useMemo(() => {
    const pcbRaw = pcbBoundary.centeredContour2D;
    if (pcbRaw.length < 3) return null;
    return pcbRaw.map((p) => ({ x: p.x, y: p.y }));
  }, [pcbBoundary.centeredContour2D]);

  // A PCB board's encoder records that carry an encoder are sockets in the faceplate like the keys': socket-only key
  // nodes, taken into the socket list with the half's keys (`useEnclosureGeometries.flatOutline.hook.ts`), each socket's
  // bottom face 1 mm over the PCB, made at the switch's base as every socket is.
  const encoderNodes = usePcbEncoderNodes(side, nodes, switchBaseZ);

  return { pcbBoundary, switchBaseZ, socketMountZ, alignedPcbContour, encoderNodes };
}
