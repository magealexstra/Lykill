/**
 * useEnclosureGeometries.plate.ts -- one flat half's plate solid, built off the render.
 *
 * Two builds (`flat/flatPlate`'s `buildFlatPlate`). The SLAB, the section extruded with its socket
 * cutouts and no socket bodies and no checks, is the live plate below Hardware and on every drag frame (a viewport
 * drag in progress, `geometryStore.activeDrag`, or the hold after a key drag): the socket models are drawn over it. A
 * part drag is no drag frame: the case is frozen through it (its inputs held, `mountToWall.hook.ts`), so the plate on
 * screen stays as it was until the drop.
 * The FULL build, the socket bodies unioned in, is the printed plate: with Hardware once the keys
 * are released (the enclosure's own timing), and so at export, which asks for Hardware. Deferred by a timeout rather
 * than computed in a `useMemo`, because the full build costs tens to hundreds of milliseconds and a memo would spend
 * that on the render thread on every slider frame. Each build is a stage under its key: the stamp of what it is built
 * from with its mode (`stageKeyOf`), so a plate is built when that moves and at no other time, and after the slab of a
 * drag that moved nothing it reads, the full plate built under the same key is shown again unbuilt. The plate is
 * exact: its key has no measure. A build that fails to construct (the socket body unreadable, or
 * `buildFlatPlate` throwing) leaves the half with no plate, neither on screen nor bound, and the collisions bar names
 * the stage (`setBuildFailures`, slot `plate`, the error kept as a `console.debug` trace): an error when the build
 * threw, a withheld line when the socket body was unreadable; the line clears when a
 * build is done again, when the inputs are not ready, and when the half leaves. A key off the board's plane refuses the
 * build (`refusal`, `useEnclosureGeometries.flatTest.ts`): the half keeps the flat engine and has no plate, and the same
 * slot carries the refusal.
 *
 * Nothing of a plate is checked here: the export's tripwire reads the bound plate (`shell/shellExport`).
 *
 * The hook returns two plates: the one on screen (a slab or a full build) and the last full build (`fullPlate`), which
 * is what the gate binds, with its own stamp. A slab never overwrites it, so below Hardware it is the plate of the
 * inputs it was built from, refused as out of date once the inputs move on, and absent until a full build is done.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useRef, useState } from 'react';
import type { ManifoldModule } from '../../manifold';
import {
  buildFlatPlate,
  isFullFlatPlate,
  type FullFlatPlateBuild,
  type FlatPlateBuild,
  type FlatPlateFasteners,
  type FlatPlateMode,
  type FlatPlatePcbMount,
  type FlatPlateBuildParams,
} from '../../flat/flatPlate';
import type { FlatOutline } from '../../flat/flatOutline';
import { parseSocketGlb, socketBandRectOf, type SocketCriticalPoints3D, type SocketSolidBody } from '../../shell/socketSolid';
import { socketModelHeightMmOf, socketPlateHeightMmOf } from '@/data/switchGeometry';
import { useGeometryStore } from '@/stores/geometryStore';
import type { PlateEdgeStyle, SwitchType } from '@/types/keyboardTypes';
import { buildFailureLine, errorText, setBuildFailures, withheldStageLine } from '../../validation/caseFailures';
import { keyIdsOf } from '../../validation/keyNamedError';
import { parseKeySocketBodies, type KeySocketGlb } from './useEnclosureGeometries.keySockets';
import { stageKeyOf } from './useEnclosureGeometries.stageKeys';
import type { PlaneRefusal } from './useEnclosureGeometries.flatTest';

/** How long a full plate build waits after its last input change, so a slider frame superseded within it is never
 * built. A slab (a few milliseconds) and a held frame do not wait. */
const PLATE_DEBOUNCE_MS = 10;

export interface HalfFlatPlateInput {
  side: 'left' | 'right';
  boardId: string;
  /** The half is in play and its board is loaded. */
  active: boolean;
  /** Why the plate cannot be built from the keys as they stand (`flatPlaneRefusal`); `null` when it can. A refused plate
   * is no plate, and the collisions bar carries this as its failure, with the keys it names. */
  refusal: PlaneRefusal | null;
  mf: ManifoldModule | null;
  /** The plate's outline: the derived one with its edits, and the wall's steps where the case is built. */
  outline: FlatOutline | null;
  /** The walls' thickness: the region inside them, which a socket's boss or pocket keeps to. */
  wallThicknessMm: number;
  sockets: SocketCriticalPoints3D[] | null;
  socketGlb: { url: string; buffer: ArrayBuffer } | null;
  /** The socket model the current inputs ask for: until `socketGlb` is that model no plate is built, and
   * the plate on screen stays as it was. */
  socketModelUrl: string;
  keySocketGlbs: ReadonlyMap<string, KeySocketGlb>;
  fasteners: FlatPlateFasteners;
  pcbMount: FlatPlatePcbMount | null;
  /** The cuts of a PCB board's parts (`mountToWall.pcbCut.ts`). */
  pcbCuts: FlatPlateBuildParams['pcbCuts'];
  /** The Cutter's plate holes (`holes/holes.cut.ts`); in the stamp. */
  holeCuts: FlatPlateBuildParams['holeCuts'];
  plateTopZMm: number;
  storedRimThicknessMm: number | null | undefined;
  hasPcb: boolean;
  edgeStyle: PlateEdgeStyle | null | undefined;
  switchType: SwitchType;
  socketVariant: string;
  /** The keys are being dragged or the hold after them has not run out (`useKeyDragHold`): the build is a frame. */
  keysHeld: boolean;
  /** The Hardware stage is asked for (`useFlatCaseStage`): the plate is built in full when no drag is in progress. */
  hardware: boolean;
  /** The stamp of the inputs a plate built now is built from (`computeFlatPlateStamp` with the socket model): with the
   * mode, the plate's stage key. */
  stamp: string | null;
}

/** The plate on screen, and the last full build of it (what the gate binds). */
export interface HalfFlatPlates {
  /** `null` while the inputs are not ready (the socket GLB, the WASM module, an outline). */
  flatPlate: FlatPlateBuild | null;
  /** The last full build, whatever its inputs were; `null` until one is done. */
  fullPlate: FullFlatPlateBuild | null;
  /** The last build when it threw: the half has no plate and the collisions bar names it; `null` otherwise. `model` is
   * set where the socket body could not be read (a model, not the board's geometry). */
  failure: { message: string; model: boolean; keyIds: readonly string[] } | null;
}

const NO_PLATES: HalfFlatPlates = { flatPlate: null, fullPlate: null, failure: null };

/** A plate's stamp with the socket model it is built from, so a plate built from any other model never
 * matches the current inputs' stamp and is never bound as current or exported. */
export function stampWithSocketModel(stamp: string, socketModelUrl: string): string {
  return `${stamp}|${socketModelUrl}`;
}

export function useHalfFlatPlate(input: HalfFlatPlateInput): HalfFlatPlates {
  const {
    side, boardId, active, refusal, mf, outline, wallThicknessMm, sockets, socketGlb, socketModelUrl, keySocketGlbs, fasteners, pcbMount, pcbCuts: mcuCut, holeCuts, plateTopZMm,
    storedRimThicknessMm, hasPcb, edgeStyle, switchType, socketVariant, keysHeld, hardware, stamp,
  } = input;
  const [plates, setPlates] = useState<HalfFlatPlates>(NO_PLATES);
  // The plate on screen is held until the next build lands for the SAME board only; a board switch drops it
  // in the render that sees the new board id.
  const [platesBoardId, setPlatesBoardId] = useState(boardId);
  if (platesBoardId !== boardId) {
    setPlatesBoardId(boardId);
    setPlates(NO_PLATES);
  }
  // A frame: a viewport drag is in progress (any gizmo) or the hold after a key drag has not run out. A frame is a
  // slab; the build after the last frame is the full one (the mode is a dependency of the build below).
  const dragging = useGeometryStore((st) => st.activeDrag !== null && st.activeDrag !== 'parts') || keysHeld;
  const mode: FlatPlateMode = hardware && !dragging ? 'full' : 'slab';
  // Read when a build is scheduled, not a dependency.
  const held = useRef(keysHeld);
  useEffect(() => {
    held.current = keysHeld;
  }, [keysHeld]);

  // THE PLATE'S STAGE KEY, the slab's and the full plate's: the stamp of what it is built from, the mode, and what the
  // stamp leaves out (the PCB, the socket bodies' bytes, the half in play, the refusal). A full plate already built
  // under the key, the last one, is handed back as it is.
  const plateKey = stageKeyOf({
    stamp, mode, hasPcb, storedRimThicknessMm, wallThicknessMm, socketGlb, keySocketGlbs, active, refusal, boardId, side,
    ready: !!mf && !!outline && !!sockets && sockets.length > 0,
  });
  // The last full build with the key it was made under (`null`: none held).
  const fullHeld = useRef<{ plate: FullFlatPlateBuild; key: string } | null>(null);

  useEffect(() => {
    if (!active || refusal !== null || !mf || !outline || !sockets || sockets.length === 0 || !socketGlb) {
      fullHeld.current = null;
      setPlates(NO_PLATES);
      return;
    }
    // The previous model's bytes, the new one still loading; the plate on screen waits for it.
    if (socketGlb.url !== socketModelUrl) return;
    const kept = fullHeld.current;
    if (mode === 'full' && kept && kept.key === plateKey) {
      setPlates({ flatPlate: kept.plate, fullPlate: kept.plate, failure: null });
      return;
    }
    let isMounted = true;
    const failWith = (message: string, model = false, keyIds: readonly string[] = []): void => {
      if (!isMounted) return;
      fullHeld.current = null;
      setPlates({ ...NO_PLATES, failure: { message, model, keyIds } });
    };
    const timer = setTimeout(() => {
      let body: SocketSolidBody;
      try {
        body = parseSocketGlb(socketGlb.buffer, mf, socketModelHeightMmOf(socketVariant, switchType), socketGlb.url);
      } catch (err) {
        console.debug(`plate socket body parse (${side}, ${socketGlb.url}) failed:`, err);
        failWith(`its socket body could not be read: ${errorText(err)}`, true);
        return;
      }
      let keyBodies: Map<string, SocketSolidBody> | null = null;
      try {
        keyBodies = parseKeySocketBodies(mf, keySocketGlbs);
        const built = buildFlatPlate({
          mf,
          body,
          bandFootprint: socketBandRectOf(socketVariant, socketGlb.url),
          plateHeightMm: socketPlateHeightMmOf(socketVariant, switchType),
          keyBodies,
          sockets,
          outline,
          wallThicknessMm,
          fasteners,
          pcbMount,
          pcbCuts: mcuCut,
          holeCuts,
          plateTopZMm,
          storedRimThicknessMm,
          hasPcb,
          edgeStyle,
          switchType,
          boardId,
          side,
          mode,
        });
        built.stamp = stampWithSocketModel(built.stamp, socketGlb.url);
        if (isMounted) {
          // A slab leaves the last full build as it was; a full plate takes its place.
          if (isFullFlatPlate(built)) fullHeld.current = { plate: built, key: plateKey };
          setPlates((prev) => ({ flatPlate: built, fullPlate: isFullFlatPlate(built) ? built : prev.fullPlate, failure: null }));
        } else {
          built.geometry.dispose();
        }
      } catch (err) {
        console.debug(`flat plate build (${side}) failed:`, err);
        failWith(errorText(err), false, keyIdsOf(err));
      } finally {
        body.manifold.delete();
        for (const keyBody of keyBodies?.values() ?? []) keyBody.manifold.delete();
      }
    }, held.current || mode === 'slab' ? 0 : PLATE_DEBOUNCE_MS);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
    // `plateKey` is what the plate reads, by value; the module and the socket model's url are read beside it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mf, socketModelUrl, plateKey]);

  // A refusal and a build that threw are the board's geometry (an error); a socket body that could not be read is a model
  // (withheld).
  // A refusal names the keys that are off the plane (its `keyIds`), and the line carries them; a build that threw carries
  // the keys its error names (`KeyNamedError`), none for an error that names none.
  const failure = refusal !== null ? { message: refusal.message, model: false, keyIds: refusal.keyIds } : plates.failure;
  const failureMessage = failure?.message ?? null;
  const failureIsModel = failure?.model ?? false;
  const failureKeyIdsKey = JSON.stringify(failure?.keyIds ?? []);
  useEffect(() => {
    if (failureMessage === null) { setBuildFailures(side, 'plate', []); return; }
    setBuildFailures(side, 'plate', [failureIsModel
      ? withheldStageLine(side, 'the plate', failureMessage)
      : buildFailureLine(side, 'the plate', failureMessage, { keyIds: JSON.parse(failureKeyIdsKey) as string[] })]);
  }, [side, failureMessage, failureIsModel, failureKeyIdsKey]);
  useEffect(() => () => setBuildFailures(side, 'plate', []), [side]);

  return plates;
}
