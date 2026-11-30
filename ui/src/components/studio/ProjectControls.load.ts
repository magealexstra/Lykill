/**
 * ProjectControls.load -- the header's Load: every file of one pick, the same in both versions. Each is told apart by
 * its content (`projectFileService.kinds`): a board project, a craft file or a hand profile; a file that is none, or
 * that fails its own check, is refused by name and the rest of the pick still loads. The project loads first (asked
 * before it leaves a board that differs from its file: Stay drops the whole pick), then the crafts and the hand
 * profiles as picked. A craft is registered for the session and the last one picked is opened as its craft; a hand
 * profile is registered for the session and joins the Hand Profile card's list, and the last one picked is selected,
 * over the project's own hand. A project, craft or profile whose id the app has loads beside it, under the next free
 * id (`projectStore.boards`, `smidLoader`, `skraLoader`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { readPickedFiles } from '@/services/projectFileService';
import { orderedPick } from '@/services/projectFileService.kinds';
import { type ProjectFile, useProjectStore } from '@/stores/projectStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useCraftStore } from '@/stores/craftStore';
import { appendLog } from '@/stores/logStore';
import { registerLoadedCraft } from '@/data/smidLoader';
import { registerLoadedSkra } from '@/data/skraLoader';
import { askBeforeLeaving } from '@/components/studio/boardSave/boardSave.seam';
import type { LykillSmidKind } from '@/types/lykillSmid';

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * Loads the pick `files` (see the file's head). `refused` hears every line a file was refused with, in the pick's
 * order: the lines of files that could not be read or told apart at once, the lines of files that failed their own
 * load once the loads ran. Each line also goes to the log.
 */
export async function loadPick(files: readonly File[], refused: (lines: readonly string[]) => void): Promise<void> {
  const say = (lines: readonly string[]): void => {
    if (lines.length === 0) return;
    for (const message of lines) appendLog({ level: 'warn', source: 'app', message });
    refused(lines);
  };
  const { project, rest, refusals } = orderedPick(await readPickedFiles(files));
  say(refusals);

  const loadRest = (): void => {
    const lines: string[] = [];
    let craft: { id: string; kind: LykillSmidKind } | null = null;
    let skraId: string | null = null;
    for (const file of rest) {
      try {
        if (file.kind === 'craft') craft = registerLoadedCraft(file.raw, file.fileName);
        else skraId = registerLoadedSkra(file.raw, file.fileName).id;
      } catch (err) {
        lines.push(`${file.fileName} is refused: ${messageOf(err)}`);
      }
    }
    if (skraId !== null) useKeyboardStore.getState().pickSkra(skraId);
    if (craft !== null) {
      useKeyboardStore.getState().setActiveStudioTab('craft');
      void useCraftStore.getState().openCraft(craft.id, craft.kind);
    }
    say(lines);
  };

  if (project === null) {
    loadRest();
    return;
  }
  // The project takes the board open away: asked after the files have been read, when the leave is certain.
  askBeforeLeaving('Opening a project', () => {
    try {
      useProjectStore.getState().hydrateProject(project.raw as ProjectFile);
    } catch (err) {
      say([`${project.fileName} is refused: ${messageOf(err)}`]);
    }
    loadRest();
  });
}
