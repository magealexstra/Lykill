/**
 * Save As Thumb Cluster: the shown board's thumb, as edited with the normal tools, written as a thumb cluster file
 * the swap list then offers. The write is the dev server's `POST /api/board-write/thumb-cluster/save`
 * (`vite.boardWrite`), into `assets/thumb_clusters/<id>/thumb-cluster.json`. Dev only.
 *
 * Per hand with an assigned primary thumb key, the shape is the cluster as SHOWN (`selectShownThumbShape`: the
 * board's own welled shape, or the swapped-in cluster's, with the per-key edits laid on) in the primary's frame;
 * each key takes its size from the shown switch, its legend from the board's base-layer binding and its part from
 * the key's pick, else the switch's. A swapped-in cluster's keys keep the cluster's own key ids; the board's own keep
 * their switch ids.
 *
 * THE NAME RULE: the id is the name's slug (`data/fileIdSlug.ts`); a name with no letter or digit is refused,
 * a built-in cluster's id is refused, a taken id is written over only when the user confirms.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SaveNameCheck } from '@/components/common/SaveNameForm';
import { legendForBinding } from '@/components/viewport/keyLegendResolver';
import { keyPartFieldsOf } from '@/components/viewport/keyModels/keyModels.keyPart';
import { listSavedThumbCluster, listThumbClusters } from '@/data/thumbClusterLoader';
import { swappedThumbKeyPrefix } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import { resolveShownThumbCluster } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.view';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { resolveLoadedBoard, resolveShownBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { selectShownThumbShape } from '@/stores/keyboardStore/keyboardStore.thumbShape';
import { fileSetsPose, type LykillHand } from '@/types/lykillBoard';
import type { ThumbClusterFile, ThumbClusterHand } from '@/types/thumbCluster';
import { FILE_ID_PATTERN, fileIdOf } from '../../../data/fileIdSlug';
import { tidyThumbClusterHand } from './ThumbClusterSave.tidy';

export type ClusterOutcome =
  | { ok: true; clusterId: string }
  | { ok: false; reason: string };

/** Where a name would be written (the shared form's check): `free` (no file yet), `taken` (another file: written over
 * on confirmation), `refused` (a built-in, shipped file), `empty` or `invalid` (no id). */
export type ClusterNameCheck = SaveNameCheck;

const HANDS: readonly LykillHand[] = ['left', 'right'];

/** What the name `name` would write (the name rule). */
export function clusterNameCheck(name: string): ClusterNameCheck {
  const trimmed = name.trim();
  if (trimmed === '') return { kind: 'empty' };
  const id = fileIdOf(trimmed);
  if (!FILE_ID_PATTERN.test(id)) return { kind: 'invalid' };
  const listed = listThumbClusters().find((c) => c.id === id);
  if (listed?.builtIn) return { kind: 'refused', id };
  return { kind: listed ? 'taken' : 'free', id };
}

/** Write a cluster file under the name's slug; `overwrite` writes over a file already there. */
async function postCluster(
  name: string, hands: ThumbClusterFile['hands'], overwrite: boolean,
): Promise<ClusterOutcome> {
  try {
    const res = await fetch('/api/board-write/thumb-cluster/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, hands, ...(overwrite ? { overwrite: true } : {}) }),
    });
    const text = await res.text();
    let parsed: { ok?: boolean; clusterId?: string; cluster?: unknown; error?: string } | null = null;
    try {
      parsed = JSON.parse(text) as { ok?: boolean; clusterId?: string; cluster?: unknown; error?: string };
    } catch {
      parsed = null;
    }
    if (res.ok && parsed?.ok && parsed.clusterId) {
      // The cluster is listed and loadable at once from the file the reply carries.
      if (parsed.cluster !== undefined) listSavedThumbCluster(parsed.clusterId, parsed.cluster);
      return { ok: true, clusterId: parsed.clusterId };
    }
    return { ok: false, reason: parsed?.error ?? `The save did not reach the cluster writer (the dev server answered ${res.status}); the file was not written.` };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/** The shown board's thumb as a cluster's hands; an error message when it cannot be read. */
function shownThumbClusterOf(): ThumbClusterFile['hands'] | string {
  const k = useKeyboardStore.getState();
  const loaded = resolveLoadedBoard();
  if (!loaded) return 'No board is loaded.';
  if (fileSetsPose(loaded)) return `${loaded.name}'s file sets where its keys stand, so its thumb is not read as a cluster.`;
  const shown = resolveShownBoard(k, loaded);
  if (!shown.assignment) return `${loaded.name} has no finger assignment. Assign it with Homing in the Edit menu first.`;
  const swapped = resolveShownThumbCluster(k);
  const bindings = shown.keymap?.layers[0]?.bindings;
  const hands: ThumbClusterFile['hands'] = {};
  for (const hand of HANDS) {
    const assigned = shown.assignment.hands[hand];
    if (!assigned || assigned.thumbs.length === 0) continue;
    if (!assigned.primaryThumb) return `The ${hand} hand has no primary thumb key assigned: set one with Homing.`;
    const shape = selectShownThumbShape(k, hand);
    if (!shape) return `The ${hand} hand's thumb cluster could not be read.`;
    // The shape names a swapped-in key by the cluster's own key id; the switch carries the swap's prefix.
    const prefix = swapped?.hands[hand] ? swappedThumbKeyPrefix(hand, swapped.id) : null;
    const switchOf = new Map(shown.switches.map((sw) => [prefix && sw.id.startsWith(prefix) ? sw.id.slice(prefix.length) : sw.id, sw]));
    const keys = shape.keys.map((key): ThumbClusterHand['keys'][number] => {
      const sw = switchOf.get(key.keyId);
      const { part, socket } = sw ? keyPartFieldsOf(sw, k.keyOverrides[sw.id]) : { part: undefined, socket: undefined };
      return {
        keyId: key.keyId,
        position: key.position,
        rotationDeg: key.rotationDeg,
        tiltXDeg: key.tiltXDeg,
        tiltYDeg: key.tiltYDeg,
        unitWidth: sw?.unitWidth ?? 1,
        unitHeight: sw?.unitHeight ?? 1,
        legend: (sw ? legendForBinding(bindings?.[sw.id]) : null) ?? '',
        ...(sw?.kind ? { kind: sw.kind } : {}), ...(part ? { part } : {}), ...(socket ? { socket } : {}),
      };
    });
    // The shape's lean (the board's own shape's, or the swapped-in cluster's) is written with its keys.
    const { leanXDeg, leanYDeg, leanZDeg } = shape;
    hands[hand] = tidyThumbClusterHand({ primaryKeyId: shape.primaryKeyId, keys, leanXDeg, leanYDeg, leanZDeg });
  }
  if (Object.keys(hands).length === 0) return 'There are no thumb keys to save.';
  return hands;
}

/**
 * Save the shown board's thumb as the cluster `name`. A taken id is written over only with `overwriteTaken` (the
 * user confirmed); a built-in id and a name with no id are refused.
 */
export async function saveShownThumbCluster(name: string, overwriteTaken: boolean): Promise<ClusterOutcome> {
  const check = clusterNameCheck(name);
  if (check.kind === 'empty') return { ok: false, reason: 'The cluster needs a name.' };
  if (check.kind === 'invalid') return { ok: false, reason: 'The name needs at least one letter or digit.' };
  if (check.kind === 'refused') return { ok: false, reason: `${check.id} is a built-in cluster; save under another name.` };
  if (check.kind === 'taken' && !overwriteTaken) return { ok: false, reason: `A cluster file ${check.id} already exists; confirm to write over it.` };
  const hands = shownThumbClusterOf();
  if (typeof hands === 'string') return { ok: false, reason: hands };
  return postCluster(name.trim(), hands, check.kind === 'taken');
}
