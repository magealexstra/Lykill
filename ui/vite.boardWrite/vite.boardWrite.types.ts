/**
 * vite.boardWrite -- types: the files, tiers and names the endpoints write under, and the error they answer with.
 * The public API is re-exported from `index.ts`.
 */

export const BOARD_FILE = 'lykill-board.json';

export const CLUSTER_FILE = 'thumb-cluster.json';

export const TIERS = ['pcbs', 'layouts'] as const;

type Tier = (typeof TIERS)[number];

export const MAX_BODY_BYTES = 8 * 1024 * 1024;

export const HANDS = ['left', 'right'] as const;

export interface BoardLocation {
  tier: Tier;
  category: string;
  id: string;
  dir: string;
  file: string;
}

export class BoardWriteError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}
