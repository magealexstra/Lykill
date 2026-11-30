/**
 * Project Metadata and Serialization Store Slice.
 *
 * Implements project file serialization and hydration. A project file whose board the app already lists loads
 * beside it, under the next free id (`projectStore.boards`).
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import { useKeyboardStore } from './keyboardStore';
import { useBoardStore } from './boardStore';
import { useGeometryStore } from './geometryStore';
import {
  type ProjectFields, projectFieldsDiffer, projectFieldsFromFile, projectFieldsOf, projectProblems,
} from './projectStore.fields';
import { type ProjectFileBoards, withProjectBoards } from './projectStore.boards';
import { isSettling, settling } from './projectStore.settling';

/** The format string every save carries and the only one a load takes. */
export const FORMAT_VERSION = '1';

/** The fields a project file has, and no others (`ProjectFile`). */
const PROJECT_FILE_FIELDS: readonly string[] = ['formatVersion', 'savedAt', 'name', 'state', 'boards', 'boardPlaces'];

/**
 * A project file. `boards` and `boardPlaces` carry the active board's file (`ProjectFileBoards`); a project file
 * without them registers no board. `state` holds the project's fields (`projectStore.fields`) and nothing else.
 */
export interface ProjectFile extends ProjectFileBoards {
  formatVersion: string;
  savedAt: string;
  name: string;
  state: ProjectFields;
}

export interface ProjectState {
  projectName: string;
  serializeProject: () => ProjectFile;
  hydrateProject: (file: ProjectFile) => void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projectName: 'Untitled Keyboard',

  serializeProject: (): ProjectFile => {
    return {
      formatVersion: FORMAT_VERSION,
      savedAt: new Date().toISOString(),
      name: get().projectName,
      state: projectFieldsOf(useKeyboardStore.getState(), useBoardStore.getState().activeBoardId),
    };
  },

  hydrateProject: (file: ProjectFile) => {
    if (!file || typeof file !== 'object') {
      throw new Error('Invalid project file: root must be an object');
    }
    if (file.formatVersion !== FORMAT_VERSION) {
      throw new Error(`Unsupported project format version: ${file.formatVersion}`);
    }
    if (!file.name || typeof file.name !== 'string') {
      throw new Error('Invalid project file: missing or invalid "name" field');
    }
    if (!file.state || typeof file.state !== 'object') {
      throw new Error('Invalid project file: missing or invalid "state" field');
    }
    // A file that is not a project of this app (a field missing, unknown or of another kind) is refused, every fault
    // named, before anything is changed.
    const extra = Object.keys(file).filter((key) => !PROJECT_FILE_FIELDS.includes(key));
    const problems = [
      ...extra.map((key) => `${key} is not a field of a project file`),
      ...projectProblems(file.state).map((p) => `${p.field} ${p.detail}`),
    ];
    if (problems.length > 0) throw new Error(`Project "${file.name}" is refused: ${problems.join('; ')}.`);

    // The project's boards are registered beside the app's before the state hydrates (a project file without boards
    // has none); the state hydrates as re-pointed.
    settling(() => withProjectBoards(file, (loaded) => {
      useKeyboardStore.getState().hydrateState(projectFieldsFromFile(loaded.state), loaded.state.activeBoardId);
      // A loaded project opens on its plate alone (the stage pills are session state).
      useGeometryStore.getState().resetCaseStages();
      set({ projectName: loaded.name });
    }));
  },
}));

// The one place an edit of the design drops a stage a pill's name built once (`geometryStore.dropCaseOnce`, which the
// export's wait reads as an edit): a change of a project field outside the app settling itself. A build's own writes
// (the stored heights, the raise it re-solves, the mounts and holes it publishes) and the export's own flags move
// inputs the halves read but are no edit, so they never reach this.
useKeyboardStore.subscribe((next, prev) => {
  if (isSettling()) return;
  if (projectFieldsDiffer(prev, next, useBoardStore.getState().activeBoardId)) useGeometryStore.getState().dropCaseOnce();
});
