/**
 * The Keyboard State Store's state type: the domain state of `keyboardTypes.ts` with the store's own load-error
 * and history-transaction fields. The domain types the store's importers take through `@/stores/keyboardStore`,
 * and the store's own action files from here, are passed on from here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  KeyboardState as BaseKeyboardState,
  KeyNode,
  SwitchType,
  KeycapProfile,
  SelectionScope,
  TransformTool,
  PlateEdgeStyle,
  KeyboardSnapshot,
  BorderEditTarget,
} from '@/types/keyboardTypes';
import type { HandSizePreset, HandBiometrics } from '@/types/keyboardTypes.handBiometrics';
import type { FastenerPoint } from '@/types/keyboardTypes.flatEdits';

interface BoardMetadataStoreState {
  /** The open board's failed load, as the collisions bar shows it; null when its file loaded or is loading. */
  boardMetadataError: string | null;
  setBoardMetadataError: (error: string | null) => void;
  /** What the flat floors raised of the open board's saved case (`caseHeldOnLoad`), by each knob's slider; null when
   * nothing. The flat engine's line, apart from the open's other lines: the bar shows it only while the board is on
   * the flat engine (`flatCaseLineShown`). Cleared by an open. */
  flatCaseLine: string | null;
}

interface HistoryTransactionStoreState {
  isTransactionActive: boolean;
  transactionBaseSnapshot: KeyboardSnapshot | null;
  startTransaction: () => void;
  commitTransaction: () => void;
  cancelTransaction: () => void;
}

interface BoardResetStoreState {
  /** Drops the open board's edits, keeping the settings, and clears the undo and redo stacks (`keyboardStore.resetBoard.ts`);
   * answers whether a board was reset (false while no board's file is loaded). */
  resetBoard: () => boolean;
}

export type KeyboardState = BaseKeyboardState &
  BoardMetadataStoreState &
  HistoryTransactionStoreState &
  BoardResetStoreState;

export type {
  KeyNode,
  SwitchType,
  KeycapProfile,
  SelectionScope,
  TransformTool,
  PlateEdgeStyle,
  HandSizePreset,
  // Read by the store's own action files.
  HandBiometrics,
  BorderEditTarget,
  FastenerPoint,
};
