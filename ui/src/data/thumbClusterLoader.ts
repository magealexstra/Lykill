/**
 * Thumb cluster files: every `assets/thumb_clusters/<id>/thumb-cluster.json`, found the
 * way `boardLoader.ts` finds boards, validated at load (`thumbClusterLoader.validation.ts`), listed and
 * loaded by id.
 *
 * The files are small (a few kB each), so they are read eagerly: the listing needs each file's name, key
 * counts and flatness, and a load is then a lookup. A cluster the app saved during the session is held from the
 * save's reply (`listSavedThumbCluster`), as the page's glob does not hold a file written since it loaded.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ThumbClusterFile, ThumbClusterHandSide } from '../types/thumbCluster';
import { THUMB_CLUSTER_POSE_EPSILON, validateThumbCluster } from './thumbClusterLoader.validation';

/** The cluster files, read eagerly by a glob Vite expands when it transforms this module. */
const clusterModules = import.meta.glob(
  '../../../assets/thumb_clusters/**/thumb-cluster.json',
  { eager: true },
) as Record<string, { default: unknown }>;

/**
 * The clusters a save wrote during this session, by id: the file as the save's reply carried it. The dev server
 * sends no hot update, so the glob above does not hold a cluster written since the page loaded; a file here lists
 * and loads as a new cluster, and stands over the glob's file for a cluster written over.
 */
const savedClusters = new Map<string, unknown>();

/** Raised by one at every change of the cluster files; what a list that follows them re-reads on. */
let clusterFilesVersion = 0;
const clusterFilesListeners = new Set<() => void>();

/** Called whenever the cluster files change (a cluster written); returns the unsubscribe. */
export function subscribeThumbClusterFiles(listener: () => void): () => void {
  clusterFilesListeners.add(listener);
  return () => clusterFilesListeners.delete(listener);
}

/** The cluster files' version (for `useSyncExternalStore` with `subscribeThumbClusterFiles`). */
export const readThumbClusterFilesVersion = (): number => clusterFilesVersion;

/**
 * A cluster a save wrote, listed and loadable at once from the file the save's reply carried: a new cluster joins
 * the lists, a cluster written over is read from the reply. The lists that follow the files re-read.
 */
export function listSavedThumbCluster(id: string, file: unknown): void {
  savedClusters.set(id, file);
  clusterFilesVersion += 1;
  clusterFilesListeners.forEach((listener) => listener());
}

/** Every cluster file as `[path, content]`: the glob's, a saved cluster's file in place of the glob's of that id, and the saved ones beside. */
function clusterEntries(): Array<[string, unknown]> {
  const entries: Array<[string, unknown]> = Object.entries(clusterModules)
    .filter(([path]) => !savedClusters.has(folderOf(path)))
    .map(([path, module]) => [path, module.default]);
  for (const [id, file] of savedClusters) entries.push([`assets/thumb_clusters/${id}/thumb-cluster.json`, file]);
  return entries;
}

/** One cluster as the dropdowns list it. */
export interface ThumbClusterListing {
  id: string;
  name: string;
  /** A style the app ships (the file's `builtIn` flag): listed under Built-in Styles, never written over. */
  builtIn: boolean;
  /** Keys per hand; a hand the file does not hold is absent. */
  keyCount: Partial<Record<ThumbClusterHandSide, number>>;
  /** Every key of every hand level with the primary (z 0) and untilted, no hand leaned out of the plane: offered on
   * flat boards. Read from
   * the shape, never stored. */
  isFlat: boolean;
}

const folderOf = (path: string): string => {
  const parts = path.split('/');
  return parts[parts.length - 2];
};

/** Is every key of `cluster` level with no tilt, and no hand leaned out of the plane (`leanXDeg`, `leanYDeg`; a lean
 * about z alone stays in it)? */
export function isThumbClusterFlat(cluster: ThumbClusterFile): boolean {
  const flat = (v: number): boolean => Math.abs(v) <= THUMB_CLUSTER_POSE_EPSILON;
  return Object.values(cluster.hands).every((hand) => flat(hand.leanXDeg ?? 0) && flat(hand.leanYDeg ?? 0)
    && hand.keys.every((k) => flat(k.position[2]) && flat(k.tiltXDeg) && flat(k.tiltYDeg)));
}

/** A cluster file that failed validation and is left out of the list: its folder's id and why (the file named). */
export interface InvalidThumbClusterFile {
  id: string;
  reason: string;
}

interface ClusterFilesRead {
  valid: Map<string, ThumbClusterFile>;
  invalid: InvalidThumbClusterFile[];
}

/** The last read of the files and the version of the files it was read at: the files are validated once per change. */
let clusterFilesRead: { version: number; read: ClusterFilesRead } | null = null;

/** Every cluster file read: the valid ones by id, and the invalid ones left out. Read again only after a change of the files. */
function readClusterFiles(): ClusterFilesRead {
  if (clusterFilesRead?.version !== clusterFilesVersion) clusterFilesRead = { version: clusterFilesVersion, read: validateClusterFiles() };
  return clusterFilesRead.read;
}

/** Every cluster file validated now. */
function validateClusterFiles(): ClusterFilesRead {
  const valid = new Map<string, ThumbClusterFile>();
  const invalid: InvalidThumbClusterFile[] = [];
  for (const [path, content] of clusterEntries()) {
    try {
      const cluster = validateThumbCluster(content, folderOf(path), path);
      valid.set(cluster.id, cluster);
    } catch (err) {
      invalid.push({ id: folderOf(path), reason: err instanceof Error ? err.message : String(err) });
    }
  }
  return { valid, invalid };
}

/** The cluster files left out of the list for failing validation, which the log names as errors (a file belongs to no
 * board, so it is no line of the collisions bar: `logReadout.appFaults.ts`). */
export function invalidThumbClusterFiles(): InvalidThumbClusterFile[] {
  return [...readClusterFiles().invalid];
}

/** Every valid cluster file, sorted by name. */
export function listThumbClusters(): ThumbClusterListing[] {
  return [...readClusterFiles().valid.values()]
    .map((cluster) => ({
      id: cluster.id,
      name: cluster.name,
      builtIn: cluster.builtIn === true,
      keyCount: Object.fromEntries(
        Object.entries(cluster.hands).map(([side, hand]) => [side, hand.keys.length]),
      ) as ThumbClusterListing['keyCount'],
      isFlat: isThumbClusterFlat(cluster),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The cluster file `id`, validated, as a fresh copy the caller may change. Throws when there is no such
 * file or it fails validation. */
export function loadThumbCluster(id: string): ThumbClusterFile {
  const entry = clusterEntries().find(([path]) => folderOf(path) === id);
  if (!entry) throw new Error(`Thumb cluster ${id} not found.`);
  return structuredClone(validateThumbCluster(entry[1], id, entry[0]));
}
