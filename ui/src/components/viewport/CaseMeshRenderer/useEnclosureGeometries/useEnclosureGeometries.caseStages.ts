/**
 * useEnclosureGeometries.caseStages.ts -- a flat half under the header's stage pills: how far it is built, the
 * edit that drops a once-built stage, and what it shows.
 *
 *   - The stage (`geometryStore.caseBuildStage`): the plate always (the slab with its socket cutouts, drawn with the
 *     socket models over it; with Hardware the full plate, the socket bodies unioned in and checked); with Walls the
 *     sidewall loft and its ridge (`buildSideEnclosure` with `hardware: false`); with Hardware the faceplate and
 *     baseplate bosses, the PCB columns, the plate's screw holes and inserts, the wall's steps and raise, the
 *     baseplate with its drill and its feet (`buildSideEnclosure` whole, `useHalfBaseplate`).
 *   - A once-built stage is dropped by an edit of the design, not by this hook (`projectStore.ts`).
 *   - What it shows (`geometryStore.caseShown{Side}`): the flat walls and hardware are built in render, so the stage
 *     on screen is the one asked for; the half is `building` while its plate is not of the current inputs, while it
 *     waits for the other half's keep-out check, and with Hardware while the baseplate's drill is not yet in for the
 *     baseplate built now. It is `failed`, and never `building`, once a stage of it threw (the walls, the plate, the
 *     join of the walls, the baseplate), among them a half whose other half could not make its plan: its line is in
 *     the collisions bar.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useLayoutEffect, useRef } from 'react';
import { caseBuildStage, caseStageReaches, useGeometryStore, type CaseBuildStage } from '@/stores/geometryStore';

/** How far the pills ask a flat half to be built. */
export function useFlatCaseStage(): { stage: CaseBuildStage; walls: boolean; hardware: boolean } {
  const stage = useGeometryStore(caseBuildStage);
  return { stage, walls: caseStageReaches(stage, 'walls'), hardware: stage === 'hardware' };
}

export function useFlatCaseStagePublish(args: {
  side: 'left' | 'right';
  /** The flat engine builds this half (and it is in play). */
  active: boolean;
  stage: CaseBuildStage;
  /** The plate on screen is not of the current inputs. */
  plateStale: boolean;
  /** A half waiting for the other half's keep-out check builds no walls meanwhile (none when the other half could not
   * make its plan: the half is `failed`). */
  awaitingScrews: boolean;
  /** A stage of the half threw (its line is in the collisions bar): the half is not building, and it shows failed. */
  failed: boolean;
  /** The baseplate built now (`null`: none) and the drilled one on screen. */
  rawBaseplate: object | null;
  drilledBaseplate: object | null;
}): void {
  const { side, active, stage, plateStale, awaitingScrews, failed, rawBaseplate, drilledBaseplate } = args;
  // The drill runs in a timeout after the baseplate is built: pending from a new raw baseplate until the drilled
  // one next changes.
  const drillRef = useRef({ raw: rawBaseplate, drilled: drilledBaseplate, pending: false });
  if (drillRef.current.raw !== rawBaseplate) {
    drillRef.current = { raw: rawBaseplate, drilled: drilledBaseplate, pending: true };
  } else if (drillRef.current.pending && drillRef.current.drilled !== drilledBaseplate) {
    drillRef.current = { ...drillRef.current, drilled: drilledBaseplate, pending: false };
  }
  const hardware = stage === 'hardware';
  const building = !failed && (plateStale || (caseStageReaches(stage, 'walls') && awaitingScrews) || (hardware && drillRef.current.pending));

  useLayoutEffect(() => {
    if (!active) return;
    useGeometryStore.getState().setCaseShown(side, { engine: 'flat', stage, building, failed });
  }, [active, side, stage, building, failed]);
  // Cleared when the half stops being the flat engine's, unless the sculpted engine has written it since.
  useLayoutEffect(() => () => {
    if (!active) return;
    const st = useGeometryStore.getState();
    if ((side === 'right' ? st.caseShownRight : st.caseShownLeft)?.engine === 'flat') st.setCaseShown(side, null);
  }, [active, side]);
}
