/**
 * exportService -- case component. Download Wrist Rest and Download Tenting Wedge: each body of the halves in play as a
 * plain STL file of its own, no zip, no project file.
 *
 * A component is the body the viewport bound to the export gate (`WristRestMesh.tsx` for the rest, `CaseMeshRenderer.tentBody.ts`
 * for the wedge), read back through `getDisplayedCaseComponents` and written with the bundle's own STL writer under the
 * bundle's own file names (`<prefix>_<component>.stl`, or `<prefix>_<component>_<side>.stl` when two halves are in play or a
 * one-body board builds its pair of rests). Only the component's own state holds it back: one that failed its checks
 * (withheld) or that is not bound yet (still building). The case is not finished, and the collisions bar's lines about
 * the case stop nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import {
  getDisplayedCaseComponent,
  getDisplayedCaseComponents,
  getWithheldCaseComponentReason,
  caseComponentFileKey,
  CASE_COMPONENT_NAME,
  type CaseComponentKey,
  type DisplayedPlateSide,
} from '@/components/viewport/shell/shellExport';
import { halfComponentLabel, wristRestLabel, wristRestSideWord } from '@/components/viewport/CaseMeshRenderer/WristRestMesh.label';
import { caseComponentStlBytes } from './exportService.mesh';
import type { ExportResult } from './exportService.types';
import { downloadBlob } from './exportService.zip';

/** The bodies that download alone, and what a line about each calls it. */
export type DownloadableComponent = Extract<CaseComponentKey, 'wrist_rest' | 'tenting_wedge'>;

/**
 * The slots whose rests an export of `sides` carries: `sides` as they are, and on a one-body board with two rests
 * (`wristRestTwoRests`) the left and the right slot, the pair's two rests, named left and right as a split board's.
 */
export function wristRestSidesOf(sides: readonly DisplayedPlateSide[]): DisplayedPlateSide[] {
  const pair = useKeyboardStore.getState().wristRestTwoRests === true && isSingleBodyBoard(useBoardStore.getState().activeBoard);
  return pair ? ['left', 'right'] : [...sides];
}

/**
 * The slots a download of `component` carries for `exportSides`: the rest's own pairing (`wristRestSidesOf`), and for
 * the wedge the sides as they are.
 */
function componentSidesOf(component: DownloadableComponent, exportSides: readonly DisplayedPlateSide[]): DisplayedPlateSide[] {
  return component === 'wrist_rest' ? wristRestSidesOf(exportSides) : [...exportSides];
}

/** The side a line about `component` names `side` by: the rest's own naming, and for the wedge the half on a split
 * board, none on a one-body board (its one wedge). */
function sideWordOf(component: DownloadableComponent, side: DisplayedPlateSide): DisplayedPlateSide | null {
  if (component === 'wrist_rest') return wristRestSideWord(side);
  return isSingleBodyBoard(useBoardStore.getState().activeBoard) ? null : side;
}

/** The line for `side`'s `component` that failed its checks, in the bar's own words ("Left half: Wrist rest failed its
 * checks (reason)"); `null` when it did not fail. The one wording, for the bar's twin in every export message. */
export function caseComponentFailure(component: DownloadableComponent, side: DisplayedPlateSide): string | null {
  const reason = getWithheldCaseComponentReason(side, component);
  if (reason === null) return null;
  const label = component === 'wrist_rest' ? wristRestLabel(side) : halfComponentLabel(side, CASE_COMPONENT_NAME[component]);
  return `${label} failed its checks${reason === '' ? '' : ` (${reason})`}`;
}

/**
 * Why `component` cannot be written for `exportSides`, or `null` when every half's is bound: a half whose component
 * failed its checks (`caseComponentFailure`, the bar names the reason as well) or has not built it yet.
 */
export function caseComponentHoldReason(component: DownloadableComponent, exportSides: readonly DisplayedPlateSide[]): string | null {
  const sides = componentSidesOf(component, exportSides);
  const name = CASE_COMPONENT_NAME[component];
  const failed = sides.flatMap((side) => caseComponentFailure(component, side) ?? []);
  const building = sides.filter((side) => getWithheldCaseComponentReason(side, component) === null && getDisplayedCaseComponent(side, component) === undefined);
  const buildingWords = building.flatMap((side) => sideWordOf(component, side) ?? []);
  const parts = [
    ...failed,
    ...(building.length > 0 ? [`${name} not built yet${buildingWords.length > 0 ? `: ${buildingWords.join(', ')}` : ''}`] : []),
  ];
  return parts.length > 0 ? parts.join('. ') : null;
}

/** Writes each `component` of `exportSides` as its own STL download (see the header). */
export function exportCaseComponent(component: DownloadableComponent, exportSides: DisplayedPlateSide[]): ExportResult {
  const boardId = useBoardStore.getState().activeBoardId;
  if (boardId === null) return { success: false, message: 'Nothing was exported: no board is open.', files: [] };
  const sides = componentSidesOf(component, exportSides);
  const hold = caseComponentHoldReason(component, sides);
  if (hold !== null) return { success: false, message: `Nothing was exported: ${hold}.`, files: [] };
  const prefix = `lykill_${boardId}`;
  const { geometries, copies } = getDisplayedCaseComponents(sides, undefined, [component]);
  const files: string[] = [];
  try {
    sides.forEach((side) => {
      const fileKey = caseComponentFileKey(component, side, sides);
      const geometry = geometries.get(fileKey);
      if (geometry === undefined) return;
      const fileName = `${prefix}_${fileKey}.stl`;
      downloadBlob(new Blob([caseComponentStlBytes(geometry, fileKey) as BlobPart], { type: 'model/stl' }), fileName);
      files.push(fileName);
    });
  } finally {
    copies.forEach((copy) => copy.dispose());
  }
  return { success: true, message: `Exported the ${CASE_COMPONENT_NAME[component].toLowerCase()} (${files.length} ${files.length === 1 ? 'file' : 'files'}).`, files };
}
