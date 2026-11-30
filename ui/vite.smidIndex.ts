/**
 * The craft index: `virtual:smid-index`, one small record per craft file under `assets/smid/<id>/lykill-smid.json`,
 * made when Vite builds the module (a production build, or the dev server's first request) by reading each file once
 * on the Node side. The record holds only what the Craft tab's picker lists before any craft is opened: the id from
 * the path, the file's name and its kind. A file whose kind cannot be read (not JSON, or a kind that is neither
 * `panel` nor `box`) is recorded with no kind and the reason, so the picker still lists it, opening it refuses it by
 * name, and the app writes the reason to the log. The
 * craft files themselves reach the browser only through the lazy glob in `src/data/smidLoader.files.ts`, one file
 * when that craft is opened, and are validated whole there.
 *
 * Dev: a craft file added, rewritten or removed invalidates the module, so the next page load lists it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import fs from 'fs';
import path from 'path';
import type { Plugin } from 'vite';
import type { LykillSmidKind } from './src/types/lykillSmid';

const SMID_FILE = 'lykill-smid.json';
const SMID_INDEX_ID = 'virtual:smid-index';
const RESOLVED_SMID_INDEX_ID = `\0${SMID_INDEX_ID}`;

/** One craft's record, as `virtual:smid-index` exports it (typed for the app in `src/data/smidLoader.index.d.ts`). */
interface SmidIndexRecord {
  id: string;
  name: string;
  kind: LykillSmidKind | null;
  /** Why the file's kind could not be read, when it could not; absent on a readable file. */
  fault?: string;
}

/** The record of one craft file: its name and kind as the file states them. A file that cannot be read, or whose kind is
 * neither `panel` nor `box`, gets its id, no kind and the reason in `fault`. */
function recordOf(id: string, file: string): SmidIndexRecord {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return { id, name: id, kind: null, fault: `cannot be read as JSON (${err instanceof Error ? err.message : String(err)})` };
  }
  const fields = typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : {};
  const name = typeof fields.name === 'string' && fields.name !== '' ? fields.name : id;
  if (fields.kind !== 'panel' && fields.kind !== 'box') {
    return { id, name, kind: null, fault: `its kind is ${JSON.stringify(fields.kind)}, neither "panel" nor "box"` };
  }
  return { id, name, kind: fields.kind };
}

/** Every `<id>/lykill-smid.json` under `smidDir`: its record and its file. */
function readSmidRecords(smidDir: string): Array<{ record: SmidIndexRecord; file: string }> {
  if (!fs.existsSync(smidDir)) return [];
  const ids = fs.readdirSync(smidDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  return ids
    .map((id) => ({ id, file: path.join(smidDir, id, SMID_FILE) }))
    .filter(({ file }) => fs.existsSync(file))
    .map(({ id, file }) => ({ file, record: recordOf(id, file) }));
}

export function smidIndexPlugin(smidDir: string): Plugin {
  return {
    name: 'smid-index',
    resolveId(id) {
      return id === SMID_INDEX_ID ? RESOLVED_SMID_INDEX_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_SMID_INDEX_ID) return undefined;
      const crafts = readSmidRecords(smidDir);
      for (const { file } of crafts) this.addWatchFile(file);
      return `export const smidIndex = ${JSON.stringify(crafts.map((c) => c.record))};`;
    },
    configureServer(server) {
      const refresh = (file: string): void => {
        if (path.basename(file) !== SMID_FILE || !file.startsWith(smidDir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_SMID_INDEX_ID);
        if (!mod) return;
        server.moduleGraph.invalidateModule(mod);
      };
      server.watcher.on('add', refresh).on('change', refresh).on('unlink', refresh);
    },
  };
}
