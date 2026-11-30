/**
 * useEnclosureGeometries.flatOutline.hook -- the flat engine's key sockets (the keys', the encoders', the parts' set in
 * the faceplate) and derived outline stage, with the outline's failure line and the missing mounting-hole warning.
 */
import { useEffect, useMemo } from 'react';
import type { ManifoldModule } from '../../manifold';
import { useGeometryStore } from '@/stores/geometryStore';
import { computeSocketCriticalPoints } from '../../shell/socketSolid';
import { deriveFlatOutline } from '../../flat/flatOutline';
import { buildFailureLine, errorText, setBuildFailures } from '../../validation/caseFailures';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import { useHalfKeySockets, type KeyModel } from './useEnclosureGeometries.keySockets';
import { useFaceplateParts } from '../../mountToWall';
import type { HalfSettings } from './useEnclosureGeometries.settings.hook';
import type { HalfPerimeter } from './useEnclosureGeometries.perimeter.hook';
import { faceplateSocketModelOf } from '../../mountToWall/mountToWall.faceplateSocket';

/**
 * PCB presence for the "no real mounting-hole data" warning is whether a PCB is rendered, never the
 * geometric flatness of the keys: a Custom Flat board (no PCB, legitimately no mounting holes) is not warned.
 */
function computeMountingHolesMissing(hasPcb: boolean, mountingHolesCount: number): boolean {
  return hasPcb && mountingHolesCount === 0;
}

export type HalfFlatOutline = ReturnType<typeof useHalfFlatOutline>;

export function useHalfFlatOutline(
  props: UseEnclosureGeometriesProps,
  settings: HalfSettings,
  perimeter: HalfPerimeter,
  mfModule: ManifoldModule | null,
) {
  const { nodes, side, activeBoardId, effectiveWallThickness, effectivePcbMargin, switchType, socketVariant, isPcbRendered } = props;
  const { plateRimMm, ledOrientation } = settings;
  const { pcbBoundary, switchBaseZ, socketMountZ, alignedPcbContour, encoderNodes } = perimeter;
  // The half's keys and the sockets its encoder records are.
  const socketNodes = useMemo(() => (encoderNodes.length > 0 ? [...nodes, ...encoderNodes] : nodes), [nodes, encoderNodes]);

  // ---- The flat engine's sockets and outline -----------------------------
  // The same `SocketCriticalPoints3D` records the sculpted engine and the socket-solid loader
  // read, evaluated once per half at the switch's base (`switchBaseZ`), each collar its key's own switch's, each top its
  // socket's seat under that base. No WASM needed, so
  // this is not gated on `mfModule`; the outline below is. The flat engine reads no cap, so none is resolved.
  const rawKeySockets = useMemo(() => {
    if (nodes.length === 0) return null;
    return socketNodes.map((node) =>
      computeSocketCriticalPoints(node, { switchType, socketVariant }, switchBaseZ)
    );
  }, [nodes.length, socketNodes, switchType, socketVariant, switchBaseZ]);
  // The parts set in the faceplate (`mountToWall.faceplate.ts`): each a socket of the plate at its seat, 5 mm clear of
  // the keys, its top the plate's top.
  const faceplate = useFaceplateParts(side, rawKeySockets, { engine: 'flat', plateTopZ: socketMountZ }, props.inPlay !== false);
  const rawFlatSockets = useMemo(
    () => (rawKeySockets && faceplate.sockets.length ? [...rawKeySockets, ...faceplate.sockets] : rawKeySockets),
    [rawKeySockets, faceplate.sockets],
  );
  const partSockets = useMemo(
    () => new Map<string, KeyModel>(faceplate.parts.filter((fp) => !fp.bored).map((fp) => [fp.part.id, faceplateSocketModelOf(fp.option, fp.hole)])),
    [faceplate.parts],
  );
  // A key whose part names a socket other than the board's (an encoder, a switch of another
  // standard or variant) takes its own, its collar redrawn at that body's footprint, and so does each part in the
  // faceplate (`useEnclosureGeometries.keySockets.ts`); `null` while that socket's GLB is still loading.
  const keySockets = useHalfKeySockets({
    rawSockets: rawFlatSockets, nodes: socketNodes, side, mf: mfModule,
    switchType, socketVariant, ledOrientation: ledOrientation || 'auto_hand', partSockets,
  });
  const flatSockets = keySockets.sockets;

  // The derived outline: the wall's outer face in plan, built from the collars (and the PCB
  // contour when the board has one) by `flat/flatOutline`. Nothing a user dragged reaches it --
  // the edit layer rides on top of it as offsets from its `derivationKey` (the outline growth stage).
  const flatOutlineDerived = useMemo((): { outline: ReturnType<typeof deriveFlatOutline> | null; error: unknown } => {
    if (!mfModule || !flatSockets || flatSockets.length === 0) return { outline: null, error: null };
    try {
      return { error: null, outline: deriveFlatOutline(mfModule, flatSockets, alignedPcbContour ?? undefined, {
        wallThicknessMm: effectiveWallThickness,
        plateRimMm,
        pcbMarginMm: effectivePcbMargin,
        boardId: activeBoardId,
        side,
      }) };
    } catch (err) {
      // Reported, never swallowed: a failed derivation leaves the half with no outline, so the
      // walls build nothing and the collisions bar names it (below), rather than a stale or
      // fabricated contour standing in for it.
      return { outline: null, error: err };
    }
  }, [mfModule, flatSockets, alignedPcbContour, effectiveWallThickness, plateRimMm, effectivePcbMargin, activeBoardId, side]);
  const flatOutline = flatOutlineDerived.outline;
  const flatOutlineError = flatOutlineDerived.error;
  useEffect(() => {
    if (flatOutlineError === null) { setBuildFailures(side, 'outline', []); return; }
    console.debug(`deriveFlatOutline (${side}) failed:`, flatOutlineError);
    setBuildFailures(side, 'outline', [buildFailureLine(side, 'the outline', errorText(flatOutlineError))]);
  }, [side, flatOutlineError]);

  // "No real mounting-hole data, PCB-column fasteners not built", published for the warning rather than building
  // nothing silently (`computeMountingHolesMissing` above).
  useEffect(() => {
    const missing = computeMountingHolesMissing(isPcbRendered, pcbBoundary.mountingHolesInFile);
    useGeometryStore.setState(
      side === 'right'
        ? { mountingHolesMissingRight: missing }
        : { mountingHolesMissingLeft: missing }
    );
  }, [side, isPcbRendered, pcbBoundary.mountingHolesInFile]);

  return { keySockets, flatSockets, flatOutline };
}
