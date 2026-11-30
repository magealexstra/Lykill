/**
 * Production Export Studio Tab.
 *
 * Draws the Export tab as shared slider cards (`common/SliderCard`, rust): the export scope (the halves in play),
 * and one-click triggers for:
 * - Binary STL 3D Mesh Bundles (zip; the plate and walls, the baseplate, one file per body per half, and the
 *   project file the header's Load reads back)
 * - Export board file and Export hand profile, at the foot of the same card (`ProductionTab.files.tsx`), the same in
 *   both versions
 * - Print Faceplate for Sizing, while a welled half is in play (zip; each welled half's faceplate with its sockets, a
 *   test fit, made in the half's worker: `exportService.faceplate.ts`)
 * - Download Wrist Rest, while the rest is on, and Download Tenting Wedge, while a flat board has its wedge on (one STL per
 *   half in scope, the body alone: `exportService.caseComponent.ts`)
 * - The Calibration Gauge card (`export/HardwareToleranceCard.tsx`): the gauge picker (a small test print of the hardware
 *   chosen) and the hardware tolerances, one slider per insert bore, magnet seat, bump-on cut and hole the board has
 * - Live Bill of Materials (BOM) Calculation & Part Manifest
 * On a PCB board the tab carries one caution under the scope (the shared bar card, aurora): no PCB board's case has
 * been printed and tested with its PCB.
 * While a craft is open the tab shows the craft's cards (`craft/CraftStageCards.tsx`) instead.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import React, { useState, useSyncExternalStore } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { CheckCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { exportFaceplateBundle, exportService, exportCaseComponent, caseComponentHoldReason, exportedSides, ExportResult, type DownloadableComponent } from '@/services/exportService';
import {
  getPlateGateVersion,
  isPlateExportable,
  subscribePlateGate,
} from '@/components/viewport/shell/shellExport';
import { describeBarBlock, FACEPLATE_BLOCKING_KINDS, useBlockingBarFailureCount } from '@/components/viewport/validation/exportRule';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { controllerTypeOf } from '@/data/wallPartKinds';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { PartPickerModal } from '@/components/viewport/PartPickerModal';
import { ExportBlockDialog } from './production/ExportBlockDialog';
import { missingExportParts, missingLinkNote, missingPartNames } from './production/production.exportBlock';
import { keyCountOnSides, keyCountsOf } from '@/stores/keyboardStore/keyboardStore.keyCounts';
import { afterNextPaint } from '@/components/common/afterNextPaint';
import { caseHalfFinished, caseShownOf, finishCaseBeforeExport } from './production/production.finishBeforeExport';
import { useCraftStore } from '@/stores/craftStore';
import { CraftExportCards } from './craft/CraftStageCards';
import { HardwareToleranceCard } from './export/HardwareToleranceCard';
import { ExportScopeCard } from './export/ExportScopeCard';
import { StlPackageCard } from './export/StlPackageCard';
import { BillOfMaterialsCard } from './export/BillOfMaterialsCard';
import { StudioCardColumn } from './studioCards';
import { BoardFileExport, HandProfileExport } from './ProductionTab.files';
import { BarCard } from '@/components/common/BarCard';
import { isPcbTierBoard } from '@/data/boardLoader';
import { usePaneMode } from '@/components/shell';

/** The caution a PCB board's Export tab opens with. */
const PCB_CASE_UNTESTED = 'No case Lykill makes for a PCB board has yet been printed and tested with its PCB. Print it and test-fit it with your own PCB before you rely on it, and expect to alter it before it fits.';

export const ProductionTab: React.FC = () => {
  const craftOpen = useCraftStore((s) => s.open !== null);
  return craftOpen ? <CraftExportCards /> : <KeyboardProductionTab />;
};

const KeyboardProductionTab: React.FC = () => {
  const {
    isSplit,
    boardHalves,
    formFactor,
    switchType,
    fastenerSize,
    hasRubberFeet,
    hasTripodMount,
    mcuType,
    parts,
    exportBlockBypassedBoards,
    wristRestEnabled,
    showTentingWedge,
  } = useKeyboardStore(
    useShallow((s) => ({
      isSplit: s.isSplit,
      boardHalves: s.boardHalves,
      formFactor: s.formFactor,
      switchType: s.switchType,
      fastenerSize: s.fastenerSize,
      hasRubberFeet: s.hasRubberFeet,
      hasTripodMount: s.hasTripodMount,
      mcuType: controllerTypeOf(s.parts),
      parts: s.parts,
      exportBlockBypassedBoards: s.exportBlockBypassedBoards,
      wristRestEnabled: s.wristRestEnabled,
      showTentingWedge: s.showTentingWedge,
      // Not read here: it re-renders the tab, so the Download Wrist Rest button's hold follows the pair.
      wristRestTwoRests: s.wristRestTwoRests,
    })),
  );

  // The halves in play are the one export scope (the Matrix tab's Left / Both / Right); this
  // tab has no selector of its own. The feet and the bill of materials count those halves only.
  const activeBoard = useBoardStore((b) => b.activeBoard);
  const activeBoardId = useBoardStore((b) => b.activeBoardId);
  const sides = exportedSides({ boardHalves, formFactor }, activeBoard);
  const halfCount = isSplit ? sides.length : 1;
  const scopeLabel = sides.length === 2 ? 'Both halves' : isSplit ? `${sides[0]} half only` : 'Single body';

  // The bumpons the baseplates are built with (every foot but the mount leg, which takes an insert), each half's own.
  const feetCount = useGeometryStore((g) => {
    if (!g.feetLeft && !g.feetRight) return null;
    const bumpons = (feet: typeof g.feetLeft): number => feet?.filter((f) => f.at !== 'mount').length ?? 0;
    return (sides.includes('left') ? bumpons(g.feetLeft) : 0) + (sides.includes('right') ? bumpons(g.feetRight) : 0);
  });

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<ExportResult | null>(null);

  // The STL button is enabled only when the plate on screen is a checked mesh
  // built from the inputs that are current now -- the export gate's own answer
  // (`shell/shellExport`), subscribed to rather than polled, so the button follows a rebuild. On a
  // sculpted board the bound body is the export's solid, plate and walls in one,
  // which the export itself makes. A half with no body at all (a
  // curved half, a Prebuilt board that is not the sculpted engine's) is not exportable and the button
  // says why.
  useSyncExternalStore(subscribePlateGate, getPlateGateVersion, getPlateGateVersion);
  const exportableSides = sides.filter((side) => isPlateExportable(side));
  const canExportPlate = exportableSides.length > 0;
  // The collisions bar is the one place a board's failures are told; the button only follows what it
  // holds of a blocking kind on the halves in play, and names no reason of its own.
  const barFailures = useBlockingBarFailureCount(sides);

  // A case export builds the hardware first, and finishes a sculpted case
  // (`production/production.finishBeforeExport`). `finishPending`: a half in scope does not show its hardware yet, or is
  // sculpted and makes its export solid only when the export asks, so the STL button stays enabled before the gate holds
  // a mesh (the export brings it); `onSculptedBoard` says the finish note applies at all.
  const onSculptedBoard = useGeometryStore((g) => sides.some((side) => caseShownOf(g, side)?.engine === 'sculpted'));
  // The welled halves in play: Print Faceplate for Sizing shows while there is one, and exports each.
  const welledSides = useGeometryStore(useShallow((g) => sides.filter((side) => caseShownOf(g, side)?.engine === 'sculpted')));
  // The faceplate test fit stops on the bar's lines about a faceplate alone (`FACEPLATE_BLOCKING_KINDS`).
  const faceplateBarFailures = useBlockingBarFailureCount(welledSides, FACEPLATE_BLOCKING_KINDS);
  const finishPending = useGeometryStore((g) => sides.some((side) => { const shown = caseShownOf(g, side); return shown !== null && (shown.engine === 'sculpted' || !caseHalfFinished(shown)); }));
  const [exportNote, setExportNote] = useState<string | null>(null);
  // The STL button is off with no line on the collisions bar: no half in play has a case. The button says so itself.
  // On a screen that shows one pane at a time the case's builders are closed with the 3D view, and the bar with them.
  const isPaneMode = usePaneMode();
  const noCaseHold = barFailures === 0 && !canExportPlate && !finishPending
    ? (isPaneMode
      ? 'No case is built: the 3D view builds it, and this screen shows the 3D view or this tab, not both'
      : 'No half in play has a case to export')
    : null;

  // The keys on the board as shown, on the halves in play: one switch and one diode each, the card's count.
  const totalKeys = useKeyboardStore((s) => (activeBoard && activeBoard.id === activeBoardId
    ? keyCountOnSides(keyCountsOf(activeBoard, s), activeBoard, sides) : 0));
  const totalFasteners = isSplit ? 6 * halfCount : 8;

  // A case export (the STL bundle). A sculpted half in scope is finished first and the export waits for the finished,
  // checked mesh at the gate (a refused finish, a cancelling edit or the time limit stops it with the reason);
  // a flat board and an already finished case go straight to the action.
  // A board missing a part its case cuts for is stopped on its first export (`production.exportBlock`); the user's
  // bypass is kept with the project, per board, so the dialog is not shown for it again.
  const [blockOpen, setBlockOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const missingParts = missingExportParts(activeBoard, { parts, isSplit });
  const blocked = missingParts.length > 0 && activeBoardId !== null && !exportBlockBypassedBoards.includes(activeBoardId);

  const handleCaseExport = async (action: () => Promise<ExportResult>) => {
    setIsExporting(true);
    setLastResult(null);
    setExportNote(null);
    try {
      // The export builds the case and reads it (a sculpted half's thin-wall sampler and cap sweep in its worker, a
      // flat half's tripwire and final walls on the main thread), so the spinner has to paint before they start.
      await afterNextPaint();
      const finish = await finishCaseBeforeExport(sides, setExportNote);
      if (!finish.ok) {
        setLastResult({ success: false, message: finish.reason, files: [] });
        return;
      }
      setExportNote(null);
      await afterNextPaint();
      const res = await action();
      setLastResult(res);
    } catch (err) {
      setLastResult({
        success: false,
        message: `Export failed: ${err instanceof Error ? err.message : String(err)}`,
        files: [],
      });
    } finally {
      setExportNote(null);
      setIsExporting(false);
    }
  };

  const runCaseExport = () => handleCaseExport(() => exportService.exportStlBundle());

  // Print Faceplate for Sizing: no finish of the whole case; each welled half's faceplate is made finished in its worker.
  const runFaceplateExport = async () => {
    setIsExporting(true);
    setLastResult(null);
    setExportNote('Making each welled half\'s faceplate with its sockets...');
    try {
      await afterNextPaint();
      setLastResult(await exportFaceplateBundle(welledSides));
    } catch (err) {
      setLastResult({ success: false, message: `Export failed: ${err instanceof Error ? err.message : String(err)}`, files: [] });
    } finally {
      setExportNote(null);
      setIsExporting(false);
    }
  };

  // Download Wrist Rest and Download Tenting Wedge: each body alone, held only by its own state; the case is neither
  // finished nor asked. The gate's version (subscribed above) re-reads the hold when one binds or fails.
  const runComponentExport = (component: DownloadableComponent) => {
    setLastResult(null);
    try {
      setLastResult(exportCaseComponent(component, sides));
    } catch (err) {
      setLastResult({ success: false, message: `Export failed: ${err instanceof Error ? err.message : String(err)}`, files: [] });
    }
  };

  return (
    <StudioCardColumn>
      <ExportScopeCard scopeLabel={scopeLabel} />
      {isPcbTierBoard(activeBoardId) && <BarCard tone="aurora" badge="Untested" title="PCB board case" prose={PCB_CASE_UNTESTED} />}
      <StlPackageCard
        onDownloadStl={() => (blocked ? setBlockOpen(true) : runCaseExport())}
        stlDisabled={isExporting || barFailures > 0 || (!canExportPlate && !finishPending)}
        barBlock={barFailures > 0 ? describeBarBlock(barFailures) : null}
        stlHold={noCaseHold}
        onSculptedBoard={onSculptedBoard}
        isExporting={isExporting}
        files={<><BoardFileExport /><HandProfileExport /></>}
        faceplate={welledSides.length > 0 ? { onPrint: () => void runFaceplateExport(), disabled: isExporting || faceplateBarFailures > 0 } : null}
        wristRest={wristRestEnabled ? { onDownload: () => runComponentExport('wrist_rest'), hold: caseComponentHoldReason('wrist_rest', sides) } : null}
        tentingWedge={showTentingWedge && welledSides.length === 0 ? { onDownload: () => runComponentExport('tenting_wedge'), hold: caseComponentHoldReason('tenting_wedge', sides) } : null}
      />
      <HardwareToleranceCard />
      {blockOpen && (
        <ExportBlockDialog
          partNames={missingPartNames(missingParts)}
          linkNote={missingLinkNote(missingParts)}
          boardName={activeBoard?.name ?? activeBoardId ?? ''}
          onClose={() => setBlockOpen(false)}
          onOpenPicker={() => { setBlockOpen(false); setPickerOpen(true); }}
          onExportWithout={() => {
            setBlockOpen(false);
            if (activeBoardId) useKeyboardStore.setState((s) => ({ exportBlockBypassedBoards: [...s.exportBlockBypassedBoards, activeBoardId] }));
            void runCaseExport();
          }}
        />
      )}
      {pickerOpen && <PartPickerModal onClose={() => setPickerOpen(false)} />}

      <BillOfMaterialsCard
        switchType={switchType}
        fastenerSize={fastenerSize}
        keyCount={totalKeys}
        fastenerCount={totalFasteners}
        controller={mcuType.replace('_', ' ')}
        bumperCount={feetCount}
        hasBumpers={hasRubberFeet}
        hasTripodMount={hasTripodMount}
      />

      {/* Export Status & Feedback Banner */}
      {isExporting && (
        <div className="flex items-center gap-3 p-3.5 rounded-lg bg-card/60 border border-glacier/25 font-mono text-xs text-pastel shadow-sm">
          <RefreshCw className="w-4 h-4 animate-spin flex-shrink-0 text-cobalt" />
          <span>{exportNote ?? 'Generating manufacturing package and binary archives...'}</span>
        </div>
      )}

      {lastResult && !isExporting && (
        <div
          className={`p-3.5 rounded-lg border font-mono text-xs space-y-1.5 shadow-sm ${
            lastResult.success
              ? 'bg-card/60 border-sage/40 text-pastel'
              : 'bg-card/60 border-coral/40 text-pastel'
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            {lastResult.success ? (
              <CheckCircle className="w-4 h-4 flex-shrink-0 text-sage" />
            ) : (
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-coral" />
            )}
            <span className={lastResult.success ? 'text-sage' : 'text-coral'}>
              {lastResult.message}
            </span>
          </div>
          {lastResult.files.length > 0 && (
            <div className="text-xs-plus text-wool font-mono pl-6">
              Files: {lastResult.files.join(', ')}
            </div>
          )}
        </div>
      )}
    </StudioCardColumn>
  );
};
