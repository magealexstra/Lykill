/**
 * toast.store -- the app's one toast: one notice at a time (`kind` saved or failed, its text). A new notice takes
 * the place of the one showing; it leaves by itself (about 3 s, a failure about 6 s) or when `clearToast` is called.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';

type ToastKind = 'saved' | 'failed';

interface ToastNotice {
  /** A new number per notice: the component restarts its timer when it changes. */
  id: number;
  kind: ToastKind;
  text: string;
  /** How long it stays, when it is not the kind's own time. */
  durationMs?: number;
}

/** How long a notice stays, by kind (ms). */
export const TOAST_DURATION_MS: Record<ToastKind, number> = { saved: 3000, failed: 6000 };

interface ToastState {
  notice: ToastNotice | null;
}

export const useToastStore = create<ToastState>(() => ({ notice: null }));

let nextId = 1;

/** Show `text` as the toast, replacing any notice showing; `durationMs` (a long text) in place of the kind's own time. */
export function showToast(kind: ToastKind, text: string, durationMs?: number): void {
  useToastStore.setState({ notice: { id: nextId++, kind, text, durationMs } });
}

/** Take the toast away. */
export function clearToast(): void {
  useToastStore.setState({ notice: null });
}
