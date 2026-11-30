/**
 * BodyLane.hook.ts -- a half's body on its worker, the part the wrist rest and the tenting wedge share: the request,
 * the guard on what a late answer may draw, the build as it is drawn, building and current, the building caution in
 * the bar, the log line, and the binding of the body to the export gate.
 *
 * A job is made whenever the body's input changes and answers one `input`; until the answer for the current one
 * arrives the body is `building`: the build before it stays drawn, the bar carries the body's caution and the export
 * has none bound. A request is not released when the input changes (each answer is drawn as it lands); an answer for
 * another board, for a body switched off, or after an unmount is ignored. A build that failed is withheld from the
 * export gate with its reason, which names it in the collisions bar and holds the exports.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useBoardStore } from '@/stores/boardStore';
import { appendLog } from '@/stores/logStore';
import { setBuildFailures } from '../validation/caseFailures';
import { bindDisplayedCaseComponent, setWithheldCaseComponent, type CaseComponentKey } from '../shell/shellExport';
import type { BodyBuild } from './BodyLane.protocol';

/** What a body gives the hook: where to ask, how a build is drawn, and the words of its lines. */
export interface BodyLaneTarget<I, B extends BodyBuild> {
  /** Asks the half's worker for a build of an input (`bodyLanesOf`). */
  request: (side: 'left' | 'right', input: I, answer: (build: B) => void) => () => void;
  /** The build's geometry, made once as its answer lands; `null` where a failed build is drawn as none. Disposed when
   * a later build is drawn in its place. */
  geometryOf: (build: B) => THREE.BufferGeometry | null;
  /** The export gate's key for this body. */
  component: CaseComponentKey;
  /** The bar's slot of the building caution and the caution's kind. */
  buildingSlot: string;
  buildingKind: 'wrist_rest_building' | 'tenting_wedge_building';
  /** The body's name at the head of a line. */
  labelOf: (side: 'left' | 'right') => string;
  /** The failure's log line says how many triangles are drawn for it (a failure drawn as its raw surface). */
  failureDrawsTriangles: boolean;
}

/** A build as it is drawn: the build and its geometry, with the input it answers and the board it was built on. */
export interface DrawnBody<I, B extends BodyBuild> {
  build: B;
  geometry: THREE.BufferGeometry | null;
  input: I;
  boardId: string;
}

export interface BodyLaneState<I, B extends BodyBuild> {
  /** The last build to land, of whatever input. */
  drawn: DrawnBody<I, B> | null;
  /** What is drawn: the last build of this board, while the body has an input. It may answer an earlier input. */
  shown: DrawnBody<I, B> | null;
  /** The body's current input has no answer yet. */
  building: boolean;
  /** The build that answers the current input; `null` while building. */
  current: DrawnBody<I, B> | null;
}

/** A half's body on its worker: `input` is what it is built from now (`null` where it has nothing to be built from).
 * `relabelOn` is whatever changes the body's name in a line, so the lines are said again under the new name. */
export function useBodyBuild<I, B extends BodyBuild>(
  target: BodyLaneTarget<I, B>,
  side: 'left' | 'right',
  input: I | null,
  relabelOn: unknown,
): BodyLaneState<I, B> {
  const activeBoardId = useBoardStore((s) => s.activeBoardId ?? '');
  const [drawn, setDrawn] = useState<DrawnBody<I, B> | null>(null);
  const liveRef = useRef({ boardId: activeBoardId, hasInput: !!input, mounted: true });
  liveRef.current.boardId = activeBoardId;
  liveRef.current.hasInput = !!input;
  useEffect(() => {
    const live = liveRef.current;
    live.mounted = true;
    return () => { live.mounted = false; };
  }, []);
  useEffect(() => {
    if (!input) {
      setDrawn(null);
      return;
    }
    target.request(side, input, (build) => {
      const live = liveRef.current;
      if (!live.mounted || !live.hasInput || live.boardId !== activeBoardId) return;
      setDrawn({ build, geometry: target.geometryOf(build), input, boardId: activeBoardId });
    });
  }, [target, side, input, activeBoardId]);

  const shown = input && drawn && drawn.boardId === activeBoardId ? drawn : null;
  const building = !!input && drawn?.input !== input;
  const current = building ? null : shown;

  // A body still being built is said in the bar, in the build lines' slot; the export has none bound meanwhile.
  useEffect(() => {
    setBuildFailures(side, target.buildingSlot, building
      ? [{ kind: target.buildingKind, message: `${target.labelOf(side)} is still building; it is left out of an export until it is built`, keyIds: [] }]
      : []);
    return () => setBuildFailures(side, target.buildingSlot, []);
  }, [target, side, building, relabelOn]);

  // Each build as it answers, in the log: its triangles, and a failure's words.
  useEffect(() => {
    if (!drawn) return;
    const label = target.labelOf(side);
    const triangles = drawn.build.positions.length / 9;
    appendLog(drawn.build.state === 'built'
      ? { level: 'note', source: 'app', message: `${label} built, ${triangles} triangles` }
      : { level: 'error', source: 'app', message: `${label} failed${target.failureDrawsTriangles ? `, ${triangles} triangles drawn` : ''}: ${drawn.build.reason.replace(/\s*\n\s*/g, ' ')}` });
  }, [target, side, drawn, relabelOn]);

  return useMemo(() => ({ drawn, shown, building, current }), [drawn, shown, building, current]);
}

/** The body's binding to the export gate, and the disposal of the geometry it binds: `geometry` is bound as the half's
 * component (`null` clears it), and `fault` withholds the component with its words (`null` clears that). Called after
 * `useBodyBuild`, whose `drawn` it disposes on replacement; the binding is cleared before the geometry is disposed. */
export function useBodyGate<I, B extends BodyBuild>(
  target: BodyLaneTarget<I, B>,
  side: 'left' | 'right',
  drawn: DrawnBody<I, B> | null,
  geometry: THREE.BufferGeometry | null,
  fault: string | null,
): void {
  const { component } = target;
  useEffect(() => {
    bindDisplayedCaseComponent(side, component, geometry);
    setWithheldCaseComponent(side, component, fault !== null ? { stamp: null, reason: fault } : null);
    return () => {
      bindDisplayedCaseComponent(side, component, null);
      setWithheldCaseComponent(side, component, null);
    };
  }, [side, component, geometry, fault]);
  useEffect(() => {
    const owned = drawn?.geometry;
    return () => { owned?.dispose(); };
  }, [drawn]);
}
