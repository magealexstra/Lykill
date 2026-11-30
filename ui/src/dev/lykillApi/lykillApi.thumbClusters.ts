/**
 * lykillApi.thumbClusters -- the Thumb tab's cluster file controls: its Save As Thumb Cluster (`saveShownThumbCluster`,
 * the shown board's thumb under a name; `overwrite` is the confirm on a taken name) and a read of the cluster list its
 * dropdown shows (`listThumbClusters`).
 *
 *   saveCluster <name> [overwrite]   the Save As Thumb Cluster button with that name (a refusal answers `{ error }`)
 *   clusters                         the cluster list as the dropdown lists it
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { saveShownThumbCluster } from '@/components/studio/thumb/ThumbClusterSave.write';
import { listThumbClusters } from '@/data/thumbClusterLoader';
import type { CommandOutcome } from './lykillApi.types';

const listOf = (): CommandOutcome => ({ clusters: listThumbClusters() });

export const THUMB_CLUSTER_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  saveCluster: async (args) => {
    const [name, flag] = args;
    if (name === undefined || args.length > 2 || (flag !== undefined && flag !== 'overwrite')) return { error: 'saveCluster takes <name> [overwrite]' };
    const outcome = await saveShownThumbCluster(name, flag === 'overwrite');
    return outcome.ok ? { saved: outcome.clusterId, ...listOf() } : { error: `saveCluster: ${outcome.reason}` };
  },
  clusters: (args) => (args.length === 0 ? listOf() : { error: 'clusters takes nothing' }),
};
