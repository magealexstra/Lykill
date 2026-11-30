/**
 * The viewport pane's zoom on a phone: the whole pane (the canvas and every overlay in it) scaled as one, the app
 * header left at its size. Nine stops of one step, the real size in the middle, four taps each way; remembered on
 * the device, never in the project. A store rather than React state so the pad, the pane and the dev channel read
 * one value.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';

const VIEWPORT_ZOOM_STEP = 0.175;
const VIEWPORT_ZOOM_TAPS_EACH_WAY = 4;
const VIEWPORT_ZOOM_KEY = 'lykill.viewportZoom';

const factorOf = (tap: number): number => Math.round((1 + tap * VIEWPORT_ZOOM_STEP) * 1000) / 1000;

function rememberedTap(): number {
  const held = Number(window.localStorage.getItem(VIEWPORT_ZOOM_KEY));
  return Number.isInteger(held) && Math.abs(held) <= VIEWPORT_ZOOM_TAPS_EACH_WAY ? held : 0;
}

interface ViewportZoomState {
  /** Taps from the real size: negative out, positive in. */
  tap: number;
  /** The pane's zoom factor (1 is the real size). */
  factor: number;
  /** One tap of the pad's minus (-1) or plus (1); a tap past an end does nothing. */
  step: (direction: -1 | 1) => void;
  /** The pad's home: the real size. */
  reset: () => void;
}

export const useViewportZoom = create<ViewportZoomState>((set, get) => ({
  tap: rememberedTap(),
  factor: factorOf(rememberedTap()),
  step: (direction) => {
    const next = Math.max(-VIEWPORT_ZOOM_TAPS_EACH_WAY, Math.min(VIEWPORT_ZOOM_TAPS_EACH_WAY, get().tap + direction));
    window.localStorage.setItem(VIEWPORT_ZOOM_KEY, String(next));
    set({ tap: next, factor: factorOf(next) });
  },
  reset: () => {
    window.localStorage.setItem(VIEWPORT_ZOOM_KEY, '0');
    set({ tap: 0, factor: 1 });
  },
}));
