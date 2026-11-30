/**
 * The craft scene: the viewport while a craft is open, in the canvas shell (`canvasShell/`) with nothing of the
 * keyboard's. It draws the open craft's panels (`craftPanel.scene.tsx`), a box's panels, the front and back with their corner blocks among them, and
 * a box's baseplate (`craftBox.scene.tsx`). Its header bar holds the craft's name and kind, the collisions bar (the pair
 * solver's lines over the craft's parts, `craftBox.clearance.ts`, as a keyboard's are; a line of the craft that names a
 * part a collision of that part, as a pair of keys' is; a refused craft file, a body that could not be built and a
 * refused save or export board warnings, the 3D engine that did not load a counted error) and the craft's own HUD, and the scene lights the parts the check names as
 * colliding. The edit bar stands on its left, and a click or tap on nothing lets the selected part go. A right-click on a part opens the viewport's right-click menu (Edit, Delete) and the Del key takes the
 * selected part off, the `+`/`=` key adds at the set's first plus (the one hotkey handler, `useViewportHotkeys.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo } from 'react';
import { useCraftStore, type OpenCraft } from '@/stores/craftStore';
import { withCaseFailures } from '../KeyboardCanvas/KeyboardCanvas.validation';
import { craftPartOf } from '@/components/studio/craft/craftPartEdits';
import { CanvasShell } from '../canvasShell/canvasShell.frame';
import { CanvasShellScene } from '../canvasShell/canvasShell.scene';
import { CanvasShellOverlayRow } from '../canvasShell/canvasShell.overlayRow';
import { GeometryHealthBanner } from '../validation';
import type { CaseFailure, ClearanceValidationReport } from '../validation/types';
import { CraftVisibilityHUD } from '../ViewportVisibilityHUD.craft';
import { useCraftBoxBuild } from './craftBox.hook';
import { CraftBoxNodes } from './craftBox.scene';
import { useCraftPanelBuild, type CraftFaceDrawn } from './craftPanel.hook';
import { craftClearanceIdsOf, craftClearanceOf, type CraftClearance } from './craftBox.clearance';
import type { LykillSmid } from '@/types/lykillSmid';
import { CraftPanelNodes } from './craftPanel.scene';
import { letCraftPartGo } from './craftPanel.taps';
import { ViewportHotkeysController } from '../useViewportHotkeys';
import { FloatingTransformToolbar } from '../FloatingTransformToolbar';
import { KeyEditLayer, useKeyEditWindowStore } from '../KeyEditWindow';

/** No part named by the check. */
const NO_IDS: ReadonlySet<string> = new Set();

/** The report while the check has nothing to read (no file yet, or the check could not run): clear until a line of the
 * craft names a part. */
const NO_REPORT: ClearanceValidationReport = {
  isValid: true,
  hasCollisions: false,
  totalErrors: 0,
  totalDeficits: 0,
  totalWarnings: 0,
  collisions: [],
  thinWebs: [],
  collidingKeyIds: new Set<string>(),
  deficitKeyIds: new Set<string>(),
  thinWebKeyIds: new Set<string>(),
  summary: 'Nothing of the craft is checked yet.',
  evaluatedPairsCount: 0,
  executionTimeMs: 0,
};

const KIND_LABEL = { panel: 'Panel', box: 'Box' } as const;

/** The craft's collision check of its parts as placed (`craftClearanceOf`), or the line of why it could not run. */
type CraftCheck = { clearance: CraftClearance; failure: null } | { clearance: null; failure: string };

function useCraftCheck(file: LykillSmid | null, faces: readonly CraftFaceDrawn[]): CraftCheck | null {
  return useMemo(() => {
    if (file === null) return null;
    try {
      return { clearance: craftClearanceOf(file, faces), failure: null };
    } catch (err) {
      console.debug(`craft collision check (${file.id}) failed:`, err);
      return { clearance: null, failure: `The collision check of ${file.name} could not run: ${err instanceof Error ? err.message : String(err)}` };
    }
  }, [file, faces]);
}

/** Publishes the check's outcome to the craft store (`CraftState.checked`) for the dev API: the lines it puts in the bar
 * (the solver's and the seam's own, or why it could not run) and the parts it names; null with no check. */
function usePublishedCheck(check: CraftCheck | null, checkedIds: ReadonlySet<string>): void {
  useEffect(() => {
    const { setChecked } = useCraftStore.getState();
    if (check === null) return setChecked(null);
    if (check.clearance === null) return setChecked({ lines: [check.failure], partIds: [] });
    const { report, lines } = check.clearance;
    setChecked({
      lines: [...report.collisions.map((c) => c.message), ...report.thinWebs.map((w) => w.message), ...lines.map((l) => l.message)],
      partIds: [...checkedIds],
    });
  }, [check, checkedIds]);
}

/** The collisions bar: the pair solver's lines (`craftBox.clearance.ts`) as a keyboard's are, and a line of the craft that
 * names a part a collision of that part (red, counted in the pill, listed in the collisions tab; the crosshair selects the
 * part); a line that names no part but carries a kind (the 3D engine that did not load) a line of that kind, counted
 * by its tier; every other line, the check's own failure and the craft file's refusal, a board warning. */
const CraftCollisionsBar: React.FC<{ refusal: string | null; check: CraftCheck | null }> = ({ refusal, check }) => {
  const failures = useCraftStore((s) => s.failures);
  const file = useCraftStore((s) => s.open?.file ?? null);
  const choosePanel = useCraftStore((s) => s.choosePanel);
  const lines = useMemo(() => [...Object.values(failures).flat(), ...(check?.clearance?.lines ?? [])], [failures, check]);
  const report = useMemo(
    () => withCaseFailures(
      check?.clearance?.report ?? NO_REPORT,
      lines.flatMap(({ message, partId, kind, recommendation, fix }): CaseFailure[] => {
        if (partId !== undefined) return [{ kind: 'part_failed', message, keyIds: [partId] }];
        return kind === undefined ? [] : [{ kind, message, keyIds: [], ...(recommendation ? { recommendation } : {}), ...(fix ? { fix } : {}) }];
      }),
      [],
    ),
    [lines, check],
  );
  const warnings = useMemo(
    () => [
      ...(refusal === null ? [] : [refusal]), ...(check?.failure ? [check.failure] : []),
      ...lines.filter((line) => line.partId === undefined && line.kind === undefined).map((line) => line.message),
    ],
    [refusal, check, lines],
  );
  const selectPart = (partId: string): void => {
    const held = file === null ? null : craftPartOf(file, partId);
    if (held !== null) choosePanel(held.face, partId);
  };
  return <GeometryHealthBanner report={report} boardWarnings={warnings} onSelectKey={selectPart} fitsBar />;
};

/** The craft's header bar, in the canvas shell's overlay row (`canvasShell.overlayRow.tsx`), which sets how its three
 * parts fit the pane: the craft's name and kind, wrapping inside the row's card; the collisions bar; the craft's HUD. */
const CraftCanvasHeaderBar: React.FC<{ open: OpenCraft; check: CraftCheck | null }> = ({ open, check }) => (
  <CanvasShellOverlayRow
    left={(
      <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-wool">
        <div className="flex items-center gap-1.5">
          <span className="text-wool/70">Craft:</span>
          <span className="text-pastel font-semibold">{open.file?.name ?? open.id}</span>
        </div>
        <span className="text-glacier/30">|</span>
        <div className="flex items-center gap-1.5">
          <span className="text-wool/70">Kind:</span>
          <span className="text-waters font-bold">{KIND_LABEL[open.kind]}</span>
        </div>
      </div>
    )}
    centre={<CraftCollisionsBar refusal={open.refusal} check={check} />}
    right={<CraftVisibilityHUD kind={open.kind} />}
  />
);

/** The open craft's viewport: the shell with its panel, and the craft's header bar. */
const OpenCraftCanvas: React.FC<{ open: OpenCraft }> = ({ open }) => {
  const faces = useCraftPanelBuild(open.file);
  const baseplate = useCraftBoxBuild(open.file);
  const check = useCraftCheck(open.file, faces);
  const checkedIds = useMemo(() => (check?.clearance ? craftClearanceIdsOf(check.clearance) : NO_IDS), [check]);
  usePublishedCheck(check, checkedIds);
  return (
    <CanvasShell
      hud={<CraftCanvasHeaderBar open={open} check={check} />}
      scene={(shell) => (
        <CanvasShellScene
          {...shell}
          // Only a left click lets the selected part go (Fiber also calls this for a double-click); a right-click on
          // nothing closes the right-click menu.
          onPointerMissed={(e) => {
            if (e.button === 2) useKeyEditWindowStore.getState().closeMenu();
            if (e.button === 0) letCraftPartGo();
          }}
          onTapMiss={letCraftPartGo}
        >
          {open.file !== null && <CraftPanelNodes craft={open.file} faces={faces} checkedIds={checkedIds} orbitControlsRef={shell.controlsRef} />}
          {open.file !== null && <CraftBoxNodes craft={open.file} baseplate={baseplate} />}
        </CanvasShellScene>
      )}
      // The edit bar, shared with the keyboard: in a craft its tools move the selected part on its panel; and the
      // right-click's menu and window, the keyboard's own.
      overlay={(
        <>
          {/* The viewport's one hotkey handler, the keyboard scene's too */}
          <ViewportHotkeysController />
          {open.file !== null && (
            <>
              <FloatingTransformToolbar />
              <KeyEditLayer />
            </>
          )}
        </>
      )}
    />
  );
};

export const CraftCanvas: React.FC = () => {
  const open = useCraftStore((s) => s.open);
  return open === null ? null : <OpenCraftCanvas open={open} />;
};
