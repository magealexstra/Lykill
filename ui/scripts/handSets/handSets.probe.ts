/**
 * handSets.probe -- THE PROMOTE'S CHECK, its read: a board opened as the app opens it (welled, in a fresh app, so on
 * the hand its file names), and every thumb key's pose dumped, untented, at no board height (`welledNodesOf`), by key
 * id: its place (mm) and its turn (the node's XYZ Euler, degrees). Run on the tree before the promote and on the tree
 * after it; `handSets.compare.mjs` reads the two dumps against each other to 0.1 mm and 0.1 degree.
 *
 *   node scripts/handSets/handSets.probe.mjs <board id> <dump.json>
 *
 * Loaded through Vite's SSR loader (`handSets.probe.mjs`). The board files are served from the tree's own
 * `assets/keyboards` (`fetch` answered from disk). Writes the dump alone.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import fs from 'node:fs';
import path from 'node:path';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { openBoardInStore } from '../plateCheck/plateCheck.open';
import { welledNodesOf } from '@/components/studio/boardSave/boardSave.riderMoves';

const k = () => useKeyboardStore.getState();

/** Wait for the store to stop changing (the open's hand pick and its holds run on the event loop). */
async function settle(): Promise<void> {
  let last = k();
  for (let turn = 0, quiet = 0; turn < 4000 && quiet < 20; turn++) {
    await new Promise((r) => setTimeout(r, 0));
    const now = k();
    quiet = now === last ? quiet + 1 : 0;
    last = now;
  }
}

/** `fetch` of a board's files answered from the tree's own `assets/keyboards`; anything else fails loudly. */
function serveAssets(repoRoot: string): void {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith('/assets/')) throw new Error(`handSets.probe: fetch of ${url} is not served`);
    const file = path.join(repoRoot, url.slice(1));
    if (!fs.existsSync(file)) return new Response('', { status: 404 });
    return new Response(fs.readFileSync(file, 'utf8'), { status: 200 });
  }) as typeof fetch;
}

const DEG = 180 / Math.PI;
const r6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/** The probe; the exit code. */
export async function run(boardId: string, out: string, repoRoot: string): Promise<number> {
  serveAssets(repoRoot);
  k().setErgonomicMode('ergonomic');
  // The app's own open, the saved moves re-solved as the app re-solves them (`plateCheck.open.ts`).
  await openBoardInStore(boardId);
  await settle();
  const board = useBoardStore.getState().activeBoard;
  if (!board || board.id !== boardId) throw new Error(`handSets.probe: ${boardId} did not open`);
  const nodes = welledNodesOf(k(), board, false).filter((n) => n.isThumb);
  if (nodes.length === 0) throw new Error(`handSets.probe: ${boardId} has no thumb key posed welled`);
  const dump = {
    board: boardId,
    hand: { handSizePreset: k().handSizePreset, skraId: k().skraId },
    keys: Object.fromEntries(nodes.map((n) => [n.keyId, { side: n.side, position: n.position.map(r6), rotationDeg: n.rotation.map((v) => r6(v * DEG)) }])),
  };
  fs.writeFileSync(out, `${JSON.stringify(dump, null, 2)}\n`);
  console.log(`handSets.probe: ${boardId} under ${dump.hand.skraId}: ${nodes.length} thumb keys to ${out}`);
  return 0;
}
