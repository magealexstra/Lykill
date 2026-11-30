/**
 * craftFile.ts -- what the open craft reads in and writes out: the Plate tab's Import DXF (a drawing's loops into the
 * open Panel's file), the Export tab's Export craft file (the craft's file downloaded, the same in both versions) and,
 * in the repository version, the header's Save (the craft's file replaced through the dev server's board write
 * endpoint, `vite.boardWrite`). Each refusal is a line in the craft's collisions bar, and changes or writes nothing.
 * The Export tab's print files are `craftExport.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { ACTION_FAILURES, useCraftStore } from '@/stores/craftStore';
import { validateSmidFile } from '@/data/smidLoader.validation';
import { readDxfPanel } from '@/data/dxf';
import { downloadJsonFile } from '@/services/projectFileService';
import { withImportedOutline } from './craftPanelEdits';

/** The outcome of a save or an export: done, or refused with the line the bar carries. */
export type CraftSaveOutcome = { ok: true; name: string } | { ok: false; reason: string };

const refuse = (reason: string): { ok: false; reason: string } => {
  useCraftStore.getState().setFailures(ACTION_FAILURES, [{ message: reason }]);
  return { ok: false, reason };
};

/**
 * Import DXF: the drawing `text`, named `source`, read as a panel's perimeter and holes and set as the open Panel's
 * outline (`withImportedOutline`). A second import sets new loops in place of the old and leaves the parts where they were; a part the
 * new perimeter leaves out is named by the build. A drawing the reader refuses, or a craft that is not a Panel, is one
 * line in the bar and the file is unchanged.
 */
export function importCraftDxf(text: string, source: string): boolean {
  const { open, editFile } = useCraftStore.getState();
  if (open === null || open.file === null) {
    refuse(`${source} was not imported: no craft is loaded.`);
    return false;
  }
  if (open.file.kind !== 'panel') {
    refuse(`${source} was not imported: only a Panel takes a drawn outline, a Box's panels are rectangles.`);
    return false;
  }
  const read = readDxfPanel(text, source);
  if ('refusal' in read) {
    refuse(`${source} was not imported: ${read.refusal}.`);
    return false;
  }
  editFile(withImportedOutline(open.file, read));
  return true;
}

/**
 * Export craft file: the open craft's file, as edited, checked whole and downloaded as `<id>-lykill-smid.json`, the
 * file a Load opens again. A file the check refuses is the bar's line, and nothing is downloaded.
 */
export function exportCraftFile(): CraftSaveOutcome {
  const { open } = useCraftStore.getState();
  if (open === null || open.file === null) return refuse('Export craft file is off: no craft is loaded.');
  const { id, file } = open;
  const fileName = `${id}-lykill-smid.json`;
  try {
    validateSmidFile(file, id, fileName);
  } catch (err) {
    return refuse(`${file.name} was not exported: ${err instanceof Error ? err.message : String(err)}`);
  }
  downloadJsonFile(file, fileName);
  useCraftStore.getState().setFailures(ACTION_FAILURES, []);
  return { ok: true, name: file.name };
}

/**
 * Save (the repository version): the open craft's file, as edited, is written over its file on disk. The file is checked whole against the schema first,
 * so an edit that left a hole or a part off its panel is refused here and not written.
 */
export async function saveCraftFile(): Promise<CraftSaveOutcome> {
  const { open } = useCraftStore.getState();
  if (open === null || open.file === null) return refuse('Save is off: no craft is loaded.');
  const { id } = open;
  const { file } = open;
  try {
    validateSmidFile(file, id, `assets/smid/${id}/lykill-smid.json`);
  } catch (err) {
    return refuse(`${file.name} was not saved: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    const res = await fetch('/api/board-write/smid/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, file }),
    });
    const reply = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!res.ok || !reply?.ok) {
      return refuse(`${file.name} was not saved: ${reply?.error ?? `the save did not reach the craft writer (the dev server answered ${res.status}); the file was not written`}.`);
    }
  } catch (err) {
    return refuse(`${file.name} was not saved: ${err instanceof Error ? err.message : String(err)}.`);
  }
  useCraftStore.getState().setFailures(ACTION_FAILURES, []);
  return { ok: true, name: file.name };
}
