/**
 * The board file behind a board id, for the preset badge's picture. A board the store has
 * loaded is read from it; any other listed board is read once through the loader and kept for the session.
 * Until the file arrives the hook returns null (the badge draws an empty frame).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { LykillBoard } from '@/types/lykillBoard';
import { useBoardStore } from '@/stores/boardStore';
import { loadBoard, readBoardFilesVersion, subscribeBoardFiles } from '@/data/boardLoader';
import { boardCategoryOf } from './boardBadges';

const loaded = new Map<string, LykillBoard>();
const pending = new Map<string, Promise<void>>();
/** The board files' version the reads above were made at: a loaded project's boards drop them. */
let readsVersion = readBoardFilesVersion();

function dropStaleReads(): void {
  const version = readBoardFilesVersion();
  if (version === readsVersion) return;
  readsVersion = version;
  loaded.clear();
  pending.clear();
}

/** Reads board `id` once; a board that cannot be read stays without a picture. */
function readOnce(id: string): Promise<void> {
  let request = pending.get(id);
  if (!request) {
    request = loadBoard(id).then(
      (board) => { loaded.set(id, board); },
      () => undefined,
    );
    pending.set(id, request);
  }
  return request;
}

/** The board file of board `id`; null for no id, an id that is not a listed board, or a file not read yet. */
export function useBoardFile(id: string | null): LykillBoard | null {
  const stored = useBoardStore((s) => (id ? s.boards[id] : undefined));
  const [, setArrivals] = useState(0);
  const filesVersion = useSyncExternalStore(subscribeBoardFiles, readBoardFilesVersion);
  dropStaleReads();

  useEffect(() => {
    if (!id || stored || loaded.has(id) || boardCategoryOf(id) === undefined) return;
    let live = true;
    void readOnce(id).then(() => { if (live) setArrivals((n) => n + 1); });
    return () => { live = false; };
  }, [id, stored, filesVersion]);

  if (!id) return null;
  return stored ?? loaded.get(id) ?? null;
}
