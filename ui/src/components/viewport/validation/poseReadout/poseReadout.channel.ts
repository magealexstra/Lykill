/**
 * poseReadout.channel.ts -- the pose block for readers outside the entry.
 *
 * The viewport hands over the nodes it draws (`setLivePoseSource`, the same source it hands the `[ POSE ]` entry), so
 * `poseTextNow` makes the entry's own text (`buildPoseBlock`, the held deltas included) whether the entry is
 * open or not. `poseHeaderOf` is the header both the entry and `poseTextNow` print.
 *
 * The sender is the dev channel's: `src/dev/lykillApi` registers it in a dev build, and the entry renders its
 * `[ SEND ]` button only while one is registered. A production build registers none, so it has no button and no
 * channel code (nothing here names a route).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useSyncExternalStore } from 'react';
import { useKeyboardStore, type KeyboardState } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { usePoseHoldStore } from '@/stores/poseHoldStore';
import type { LykillBoard } from '@/types/lykillBoard';
import { isSculptedEngineBoard, SCULPTED_ENGINE_VERSION } from '../../sculpted/sculptedShell/sculptedShell.engine';
import { buildPoseBlock, poseTextOf, poseTextToString } from './poseReadout.format';
import type { PoseHeader, PoseReadoutSource } from './poseReadout.types';

export type PoseHeaderSettings = Pick<KeyboardState,
  'handSizePreset' | 'ergonomicsTentingDeg' | 'ergonomicsTiltDeg'
  | 'ergonomicMode' | 'useStandardPcb' | 'assignmentEditsByBoard'> & { activeBoardId: string | null };

/** The sculpted engine's version when it builds the board, else `flat`. */
export function engineNameOf(settings: Pick<KeyboardState, 'ergonomicMode' | 'useStandardPcb' | 'assignmentEditsByBoard'>, board: LykillBoard | null): string {
  return isSculptedEngineBoard(settings, board) ? String(SCULPTED_ENGINE_VERSION) : 'flat';
}

export function poseHeaderOf(settings: PoseHeaderSettings, board: LykillBoard | null): PoseHeader {
  return {
    boardId: settings.activeBoardId ?? 'none',
    handSize: String(settings.handSizePreset),
    // The tent and tilt are the welled engine's; a flat board has none (its tenting is a wedge printed apart).
    tentDeg: engineNameOf(settings, board) === 'flat' ? null : settings.ergonomicsTentingDeg,
    tiltDeg: engineNameOf(settings, board) === 'flat' ? null : settings.ergonomicsTiltDeg,
    engine: engineNameOf(settings, board),
  };
}

let liveSource: PoseReadoutSource | null = null;
const liveListeners = new Set<() => void>();

/** The viewport's shown nodes, as it hands them to the entry; null when no viewport is drawn. */
export function setLivePoseSource(source: PoseReadoutSource | null): void {
  liveSource = source;
  liveListeners.forEach((listener) => listener());
}

/** The viewport's shown nodes now (`setLivePoseSource`), re-read whenever it hands over new ones; null when none is drawn. */
export function useLivePoseSource(): PoseReadoutSource | null {
  return useSyncExternalStore(
    (listener) => { liveListeners.add(listener); return () => { liveListeners.delete(listener); }; },
    () => liveSource,
  );
}

/**
 * The entry's text now, as one string (the held deltas included); null before the viewport has drawn. `trace` true
 * prints every switch's stage lines under its row (the API's `sendPose trace`).
 */
export function poseTextNow(options: { trace?: boolean } = {}): string | null {
  if (!liveSource) return null;
  const block = buildPoseBlock(liveSource.nodes, liveSource.fileSwitches,
    poseHeaderOf({ ...useKeyboardStore.getState(), activeBoardId: useBoardStore.getState().activeBoardId }, useBoardStore.getState().activeBoard));
  return poseTextToString(poseTextOf(block, usePoseHoldStore.getState().held, { trace: options.trace === true }));
}

/** Posts a pose text; resolves true when the receiver took it. */
export type PoseSender = (text: string) => Promise<boolean>;

let sender: PoseSender | null = null;
const senderListeners = new Set<() => void>();

export function registerPoseSender(next: PoseSender | null): void {
  sender = next;
  senderListeners.forEach((listener) => listener());
}

/** The registered sender, or null (always null in a production build). */
export function usePoseSender(): PoseSender | null {
  return useSyncExternalStore(
    (listener) => { senderListeners.add(listener); return () => { senderListeners.delete(listener); }; },
    () => sender,
  );
}
