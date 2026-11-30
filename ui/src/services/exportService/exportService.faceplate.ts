/**
 * exportService -- faceplate. Print Faceplate for Sizing: a zip of each welled half's faceplate alone, a test print of
 * the switches' fit before the whole case is printed.
 *
 * Each file is one half's FACEPLATE, finished and exact: the plate stage's solid with every socket's whole GLB unioned
 * into its hole by the join the finished case uses (`makeSculptedFaceplate`, `sculptedShell.faceplate.ts`), made in the
 * half's worker for this export only. Halves are never combined: one file per half, named after the half on a split
 * board (`<prefix>_faceplate_left.stl`). The zip carries the manifest, which names the files a test fit, and the
 * project file, as the STL bundle does; nothing else.
 *
 * The export asks the collisions bar first, as the STL bundle does, but only for the lines about a faceplate
 * (`FACEPLATE_BLOCKING_KINDS`): a foot, a thin wall of the case or a broken case does not stop a print of the plate. A
 * half whose faceplate cannot be finished, or whose faceplate solid fails its tripwire, ships nothing: its reason is a
 * line in the bar (`faceplate_unfinished`, which stops no export) and in the message; the other half still ships. With
 * none finished, nothing is downloaded.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { exportProjectFile } from '@/stores/projectStore.export';
import { BAR_NOT_READY_MESSAGE, barReportsBoard, blockingBarFailureCount, describeBarBlock, FACEPLATE_BLOCKING_KINDS } from '@/components/viewport/validation/exportRule';
import { faceplateUnfinishedLine, setBuildFailures } from '@/components/viewport/validation/caseFailures';
import { makeSculptedFaceplate } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.faceplate';
import { flatShadedGeometry } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.geometry';
import type { DisplayedPlateSide } from '@/components/viewport/shell/shellExport';
import { exportBufferGeometryToBinarySTL } from './exportService.mesh';
import type { ExportResult, ZipFileEntry } from './exportService.types';
import { buildZipArchive, downloadBlob } from './exportService.zip';

/** The faceplate test fit of each of `welledSides` (the welled halves in play), downloaded as one zip (see the header). */
export async function exportFaceplateBundle(welledSides: readonly DisplayedPlateSide[]): Promise<ExportResult> {
  const { activeBoardId: boardId, activeBoard } = useBoardStore.getState();
  if (boardId === null) return { success: false, message: 'Nothing was exported: no board is open.', files: [] };
  if (welledSides.length === 0) return { success: false, message: 'Nothing was exported: no welled half is in play.', files: [] };
  if (!barReportsBoard()) return { success: false, message: `${BAR_NOT_READY_MESSAGE}.`, files: [] };
  const blocking = blockingBarFailureCount(welledSides, { kinds: FACEPLATE_BLOCKING_KINDS });
  if (blocking > 0) return { success: false, message: `Nothing was exported: ${describeBarBlock(blocking)}.`, files: [] };
  const prefix = `lykill_${boardId}`;
  const bodies = activeBoard?.topology.bodies ?? [];
  const split = bodies.includes('left') && bodies.includes('right');

  // The halves' own workers make them side by side.
  const outcomes = await Promise.all(welledSides.map((side) => makeSculptedFaceplate(side)));
  const zipEntries: ZipFileEntry[] = [];
  const refused: string[] = [];
  welledSides.forEach((side, i) => {
    const outcome = outcomes[i];
    if (!outcome.ok) {
      refused.push(outcome.reason);
      setBuildFailures(side, 'faceplate', [faceplateUnfinishedLine(side, outcome.reason)]);
      return;
    }
    setBuildFailures(side, 'faceplate', []);
    const name = `${prefix}_faceplate${split ? `_${side}` : ''}.stl`;
    const geometry = flatShadedGeometry(outcome.mesh);
    try {
      zipEntries.push({ name, content: exportBufferGeometryToBinarySTL(geometry, `Lykill faceplate test fit${split ? ` ${side}` : ''}`) });
    } finally {
      geometry.dispose();
    }
  });
  if (zipEntries.length === 0) {
    return { success: false, message: `Nothing was exported: ${refused.join('; ')}.`, files: [] };
  }

  const projectFileName = `${prefix}.lykill.json`;
  zipEntries.push({
    name: `${prefix}_faceplate_manifest.json`,
    content: JSON.stringify(
      {
        preset: boardId,
        purpose: 'test fit',
        note: 'Each file is one half\'s faceplate alone, the plate with its sockets: a fast print to check the switches\' fit before the whole case is printed. It is not the case.',
        exported_components: zipEntries.map((e) => e.name),
        project_file: projectFileName,
        units: 'mm',
        format: 'Binary STL (IEEE 754 float32)',
      },
      null,
      2,
    ),
  });
  // The project file the Export tab's Export board file carries: the board as the header's Save would write it, and the
  // project without the edits that board holds (`exportProjectFile`); a board that cannot be built stops the export.
  const project = await exportProjectFile();
  if (!project.ok) return { success: false, message: `Nothing was exported: the project file could not be built: ${project.reason}`, files: [] };
  zipEntries.push({ name: projectFileName, content: JSON.stringify(project.file, null, 2) });
  downloadBlob(buildZipArchive(zipEntries), `${prefix}_faceplate_test_fit.zip`);

  return {
    success: true,
    message: `Exported the faceplate test fit (${zipEntries.length} files).`
      + (refused.length > 0 ? ` Not written: ${refused.join('; ')}.` : ''),
    files: zipEntries.map((e) => e.name),
  };
}
