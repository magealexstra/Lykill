/**
 * useEnclosureGeometries.socketBody.hook -- the socket body stage: the socket GLB's bytes, its parsed extents and
 * the socket footprints in plan, with their failure lines.
 */
import { useEffect, useMemo, useState } from 'react';
import type { ManifoldModule } from '../../manifold';
import { useGeometryStore } from '@/stores/geometryStore';
import { fetchSocketGlbBytes, parseSocketGlb, socketBodyFootprint } from '../../shell/socketSolid';
import { socketModelHeightMmOf } from '@/data/switchGeometry';
import { withheldStageLine, errorText, setBuildFailures } from '../../validation/caseFailures';
import { resolveSocketModelPath } from '../../keyModels/keyModels.socketPaths';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import type { HalfSettings } from './useEnclosureGeometries.settings.hook';
import type { HalfFlatOutline } from './useEnclosureGeometries.flatOutline.hook';

export type HalfSocketBody = ReturnType<typeof useHalfSocketBody>;

export function useHalfSocketBody(
  props: UseEnclosureGeometriesProps,
  settings: HalfSettings,
  outline: HalfFlatOutline,
  mfModule: ManifoldModule | null,
) {
  const { side, switchType, socketVariant } = props;
  const { ledOrientation } = settings;
  const { flatSockets, keySockets } = outline;

  // The socket GLB's bytes, fetched once per asset. Bytes and not a parsed body: a `Manifold` is a
  // WASM handle, and one held in React state outlives renders that may already have deleted it --
  // the build below parses its own template from these bytes and deletes it in the same call.
  const socketGlbUrl = useMemo(
    () => resolveSocketModelPath(socketVariant, switchType, side, ledOrientation || 'auto_hand'),
    [socketVariant, switchType, side, ledOrientation]
  );
  const [socketGlb, setSocketGlb] = useState<{ url: string; buffer: ArrayBuffer } | null>(null);
  const [socketGlbLoadError, setSocketGlbLoadError] = useState<unknown>(null);

  useEffect(() => {
    setSocketGlbLoadError(null);
    if (!socketGlbUrl) {
      setSocketGlb(null);
      return;
    }
    let isMounted = true;
    fetchSocketGlbBytes(socketGlbUrl)
      .then((buffer) => { if (isMounted) setSocketGlb({ url: socketGlbUrl, buffer }); })
      .catch((err) => {
        // Reported, never swallowed: without the socket body there is no plate, and nothing
        // substitutes a synthesized sleeve for it; the collisions bar names it (below).
        console.debug(`socket GLB load (${side}, ${socketGlbUrl}) failed:`, err);
        if (isMounted) { setSocketGlb(null); setSocketGlbLoadError(err); }
      });
    return () => { isMounted = false; };
  }, [socketGlbUrl, side]);
  useEffect(() => {
    setBuildFailures(side, 'socketLoad', socketGlbLoadError === null ? [] : [withheldStageLine(side, 'the socket body', errorText(socketGlbLoadError))]);
  }, [side, socketGlbLoadError]);

  // The socket footprints in plan, from the socket body itself: the body's own X/Y extent
  // at each socket's pose. The outline grows until no default boss lands on one, and the screw gizmo stops a
  // slide at one. Only the two extents are kept out of the parse; the WASM handle is freed here.
  const socketBodyParsed = useMemo((): { extents: { halfExtentXMm: number; halfExtentYMm: number } | null; error: unknown } => {
    if (!mfModule || !socketGlb) return { extents: null, error: null };
    try {
      const body = parseSocketGlb(socketGlb.buffer, mfModule, socketModelHeightMmOf(socketVariant, switchType), socketGlb.url);
      const extents = { halfExtentXMm: body.halfExtentXMm, halfExtentYMm: body.halfExtentYMm };
      body.manifold.delete();
      return { extents, error: null };
    } catch (err) {
      return { extents: null, error: err };
    }
  }, [mfModule, socketGlb, socketVariant, switchType]);
  const socketBodyExtents = socketBodyParsed.extents;
  const socketBodyParseError = socketBodyParsed.error;
  useEffect(() => {
    if (socketBodyParseError !== null) console.debug(`socket GLB parse (${side}) failed:`, socketBodyParseError);
    setBuildFailures(side, 'socketParse', socketBodyParseError === null ? [] : [withheldStageLine(side, 'the socket body', errorText(socketBodyParseError))]);
  }, [side, socketBodyParseError]);
  useEffect(() => () => {
    for (const slot of ['outline', 'socketLoad', 'socketParse', 'bossClearance']) setBuildFailures(side, slot, []);
  }, [side]);
  // A key on its own socket has its keep-out plan (the socket's, the part's and its board's together).
  const keySocketLoops = keySockets.keepOutLoops;
  const socketFootprints = useMemo(
    () => (socketBodyExtents && flatSockets
      ? flatSockets.map((s) => keySocketLoops.get(s.keyId) ?? socketBodyFootprint(socketBodyExtents, s))
      : null),
    [socketBodyExtents, flatSockets, keySocketLoops]
  );
  useEffect(() => {
    useGeometryStore.setState(
      side === 'right' ? { plateSocketFootprintsRight: socketFootprints } : { plateSocketFootprintsLeft: socketFootprints }
    );
  }, [socketFootprints, side]);

  return { socketGlbUrl, socketGlb, socketFootprints };
}
