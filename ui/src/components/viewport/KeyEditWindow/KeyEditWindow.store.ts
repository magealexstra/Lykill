/**
 * KeyEditWindow.store -- what the viewport's right-click has open: the menu (what it was opened on and where the pointer
 * was) and the key edit window (what it edits). A session's UI state, never saved and never in the undo history. The
 * menu is opened by the one pointer seat every pickable wears (`keyModels.keyPointer.ts`), closed by a pick of one of its
 * entries, Escape, a press outside it or a right-click on empty canvas; the window by its close, Cancel or Escape, and
 * on its own when what it shows leaves the selection (a part, a mark, a craft's part: their cards read the selection).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';

/** What a right-click opened the menu on: a key, a part of the board (by its instance and half), the selected mark of a
 * PCB's model, or a craft's part. */
export type PickMenuTarget =
  | { kind: 'key'; keyId: string }
  | { kind: 'part'; id: string; side: 'left' | 'right' }
  | { kind: 'zone' }
  | { kind: 'craftPart'; partId: string };

/** What the window edits: the keys it was opened on (pinned, never the live selection), a part, the selected mark, a
 * craft's part. */
export type KeyEditTarget =
  | { kind: 'keys'; keys: readonly string[] }
  | { kind: 'part'; id: string; side: 'left' | 'right' }
  | { kind: 'zone' }
  | { kind: 'craftPart'; partId: string };

interface KeyEditWindowState {
  /** The menu open, its target and the pointer's place on the screen (px); null when closed. */
  menu: { target: PickMenuTarget; x: number; y: number } | null;
  /** The window open; null when closed. */
  window: KeyEditTarget | null;
  openMenu: (target: PickMenuTarget, x: number, y: number) => void;
  closeMenu: () => void;
  openWindow: (target: KeyEditTarget) => void;
  closeWindow: () => void;
}

export const useKeyEditWindowStore = create<KeyEditWindowState>((set) => ({
  menu: null,
  window: null,
  openMenu: (target, x, y) => set({ menu: { target, x, y } }),
  closeMenu: () => set({ menu: null }),
  openWindow: (target) => set({ window: target, menu: null }),
  closeWindow: () => set({ window: null }),
}));
