/**
 * exportService -- service. The export pipeline: the binary STL bundle (zip, with the project file).
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { exportProjectFile } from '@/stores/projectStore.export';
import { caseComponentFileKey, exportGatedPlateStlBytes, getDisplayedCaseComponents, getExportablePlateBindings, plateBodyLabel, settleFinalWalls, settleTripwire, staleWallsSides, wallsStaleMessage } from '@/components/viewport/shell/shellExport';
import { BAR_NOT_READY_MESSAGE, barReportsBoard, blockingBarFailureCount, describeBarBlock } from '@/components/viewport/validation/exportRule';
import { getManifold } from '@/components/viewport/manifold';
import { readWristRestWeightFigures } from '@/components/viewport/CaseMeshRenderer/WristRestWeights';
import { partsSetInAdjust } from '@/components/viewport/mountToWall/mountToWall.export';
import { partCapFiles } from '@/components/viewport/mountToWall/mountToWall.caps';
import type * as THREE from 'three';
import { caseComponentStlBytes, DAG_STAGE_KEYS, exportBufferGeometryToBinarySTL } from './exportService.mesh';
import { exportedSides } from './exportService.sides';
import { caseComponentFailure, wristRestSidesOf } from './exportService.caseComponent';
import { wristRestSideWord, wristRestSideWords } from '@/components/viewport/CaseMeshRenderer/WristRestMesh.label';
import type { ExportResult, ZipFileEntry } from './exportService.types';
import { buildZipArchive, downloadBlob } from './exportService.zip';

// -----------------------------------------------------------------------------
// Production Export Service Pipeline
// -----------------------------------------------------------------------------

class ExportService {
  /**
   * Export the binary STL bundle: each body of each half in play (the switch plate or the sculpted case, the
   * walls, the baseplate with its legs, the tenting wedge, the wrist rest), each part's printed cap on its own per half
   * (`mountToWall.caps.ts`), the manifest, and the project file
   * (`<prefix>.lykill.json`) the header's Load reads back.
   */
  public async exportStlBundle(): Promise<ExportResult> {
    const state = useKeyboardStore.getState();
    const boardId = useBoardStore.getState().activeBoardId;
    if (boardId === null) return { success: false, message: 'Nothing was exported: no board is open.', files: [] };
    const prefix = `lykill_${boardId}`;

    const zipEntries: ZipFileEntry[] = [];

    // Every body comes from the shellExport gate -- the exact mesh objects the viewport built, the plate (the flat
    // switch plate, or the whole sculpted case) carrying the stamp of the inputs it was built from
    // (`shell/shellExport`). Visibility toggles gate nothing here: a plate the tripwire passed exports whether it is
    // shown or hidden.
    //
    // Every component ships as its own file -- the plate with its sockets (or the sculpted case, one solid), the
    // walls, the baseplate (the drilled solid on screen, legs and all), the tenting wedge, the wrist rest, one entry
    // each per half.
    //
    // The export asks the collisions bar: a failure of a blocking kind on a half exported stops it, the bar naming what
    // it is. What the export reads itself is complete the moment it is read, while the bar learns of it a render later,
    // so the export counts those reads in place of the bar's own lines of their kind (`FreshRead`): the flat plate's
    // tripwire (one body, genus against the expected count, once for the build) and the flat walls as they print, the
    // parts' bodies set in from scratch (the view draws each mount at its seat and joins nothing). A welled half's
    // tripwire, thin wall, cap strikes and baseplate fit are read by its own job and ride on the solid's binding.
    const requestedSides = exportedSides(state, useBoardStore.getState().activeBoard);
    const mf = await getManifold();
    // `made` holds the bodies so made, disposed below once written (or at once when the export is stopped).
    const made: THREE.BufferGeometry[] = [];
    const adjust = await partsSetInAdjust(useKeyboardStore.getState(), mf, made);
    // The parts were read just now; walls bound for other inputs or other part reports than the ones that stand now are
    // not what they would be set into.
    const staleBeforeReads = staleWallsSides(requestedSides);
    if (staleBeforeReads.length > 0) {
      made.forEach((body) => body.dispose());
      return { success: false, message: wallsStaleMessage(staleBeforeReads), files: [] };
    }
    const fresh = [...settleTripwire(mf, requestedSides), ...settleFinalWalls(mf, requestedSides, adjust)];
    const blocking = blockingBarFailureCount(requestedSides, { fresh });
    if (!barReportsBoard()) {
      made.forEach((body) => body.dispose());
      return { success: false, message: BAR_NOT_READY_MESSAGE + '.', files: [] };
    }
    if (blocking > 0) {
      made.forEach((body) => body.dispose());
      return { success: false, message: `Nothing was exported: ${describeBarBlock(blocking)}.`, files: [] };
    }
    const plateStl = exportGatedPlateStlBytes(exportBufferGeometryToBinarySTL, requestedSides, 'Lykill', adjust);

    // `copies` are the turned walls the gate made for this export (the rest are the viewport's own meshes);
    // they are disposed below once written, and nothing else here may dispose a body.
    const { geometries: caseComponents, copies, stale } = getDisplayedCaseComponents(requestedSides, adjust);
    // A one-body board with two rests writes them as a left and a right file, in place of the one plain rest.
    const restSides = wristRestSidesOf(requestedSides);
    const extraRestSides = restSides.filter((side) => !requestedSides.includes(side));
    if (state.wristRestEnabled && extraRestSides.length > 0) {
      const failure = extraRestSides.map((side) => caseComponentFailure('wrist_rest', side)).find((line) => line !== null);
      if (failure !== undefined) {
        copies.forEach((copy) => copy.dispose());
        made.forEach((body) => body.dispose());
        return { success: false, message: `Nothing was exported: ${failure}.`, files: [] };
      }
      caseComponents.delete('wrist_rest');
      const rests = getDisplayedCaseComponents(restSides, undefined, ['wrist_rest']);
      rests.geometries.forEach((geometry, key) => caseComponents.set(key, geometry));
      copies.push(...rests.copies);
    }
    // Walls that went stale during the awaits above are caught here, in the same turn they are taken.
    if (stale.length > 0) {
      copies.forEach((copy) => copy.dispose());
      made.forEach((body) => body.dispose());
      return { success: false, message: wallsStaleMessage(stale), files: [] };
    }

    // An enabled wrist rest is a part of every half in play, whether
    // or not its viewport layer is shown. A half whose rest is not bound has not built it yet (one that failed is in the
    // bar and stopped the export above); say so rather than leave it out silently.
    const restExpected = state.wristRestEnabled;
    const restNotBuilt = restExpected
      ? restSides.filter((side) => !caseComponents.has(caseComponentFileKey('wrist_rest', side, restSides)))
      : [];
    // The print pause for each exported rest with weight pockets: the layer, over its base, at which every cavity is
    // still open for the weights.
    const restPauses = restExpected
      ? restSides.flatMap((side) => {
        const pauseMm = restNotBuilt.includes(side) ? null : readWristRestWeightFigures(side)?.pauseMm ?? null;
        return pauseMm === null ? [] : [{ side, pauseMm }];
      })
      : [];

    try {
      caseComponents.forEach((geom, compId) => {
        zipEntries.push({ name: `${prefix}_${compId}.stl`, content: caseComponentStlBytes(geom, compId) });
      });
    } finally {
      copies.forEach((copy) => copy.dispose());
      made.forEach((body) => body.dispose());
    }

    plateStl.bytes.forEach((stlBytes, compId) => {
      zipEntries.push({ name: `${prefix}_${compId}.stl`, content: stlBytes });
    });

    // Every printed piece of a part ships as its own file: a part's cap (the joystick socket's lid), one per half.
    const caps = await partCapFiles(mf, requestedSides);
    caps.caps.forEach(({ key, geometry }) => {
      try {
        zipEntries.push({ name: `${prefix}_${key}.stl`, content: exportBufferGeometryToBinarySTL(geometry, `Lykill ${key}`) });
      } finally {
        geometry.dispose();
      }
    });

    // The project file rides in the bundle, the file the header's Load reads unchanged. It is a
    // read of the stores: nothing is marked clean and no state changes. It is named under
    // `project_file` in the manifest, not under `exported_components` (which lists the meshes).
    const projectFileName = `${prefix}.lykill.json`;

    // Add info manifest
    zipEntries.push({
      name: `${prefix}_stl_manifest.json`,
      content: JSON.stringify(
        {
          preset: boardId,
          exported_components: zipEntries.map((e) => e.name),
          project_file: projectFileName,
          dag_stages: DAG_STAGE_KEYS,
          ...(restPauses.length > 0 ? { wrist_rest_weight_pause_mm: Object.fromEntries(restPauses.map((p) => [p.side, Number(p.pauseMm.toFixed(2))])) } : {}),
          units: 'mm',
          format: 'Binary STL (IEEE 754 float32)',
        },
        null,
        2
      ),
    });
    // The project file the Export tab's Export board file carries: the board as the header's Save would write it, and
    // the project without the edits that board holds (`exportProjectFile`); a board that cannot be built stops the export.
    const project = await exportProjectFile();
    if (!project.ok) return { success: false, message: `Nothing was exported: the project file could not be built: ${project.reason}`, files: [] };
    zipEntries.push({ name: projectFileName, content: JSON.stringify(project.file, null, 2) });

    const zipBlob = buildZipArchive(zipEntries);
    downloadBlob(zipBlob, `${prefix}_stl_bundle.zip`);

    // A half with no current plate on screen is named, never left out silently: a bundle can legitimately carry the
    // walls and no plate; the export never falls back silently.
    const plateSides = getExportablePlateBindings(requestedSides).map((b) => b.side);
    const notWritten = requestedSides.filter((side) => !plateSides.includes(side));
    return {
      success: true,
      message: `Exported binary STL mesh bundle (${zipEntries.length} files).`
        + (notWritten.length > 0 ? ` ${requestedSides.some((side) => plateBodyLabel(side) === 'Case') ? 'Case' : 'Switch plate'} not written: ${notWritten.join(', ')}.` : '')
        + restPauses.map((p) => ` Wrist rest weights${wristRestSideWord(p.side) === null ? '' : ` (${wristRestSideWord(p.side)})`}: pause the print at ${p.pauseMm.toFixed(1)} mm over the base, drop the weights in, then resume.`).join('')
        + (restNotBuilt.length > 0 ? ` Wrist rest not written (not built yet)${wristRestSideWords(restNotBuilt).length > 0 ? `: ${wristRestSideWords(restNotBuilt).join(', ')}` : ''}.` : '')
        + (caps.notWritten.length > 0 ? ` Part cap not written: ${caps.notWritten.join('; ')}.` : ''),
      files: zipEntries.map((e) => e.name),
    };
  }
}

export const exportService = new ExportService();
