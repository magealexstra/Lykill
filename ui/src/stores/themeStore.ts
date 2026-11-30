/**
 * The theme store: the active theme, mirrored onto the document's `data-theme` attribute, and the step to the next
 * of the three themes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';

export type ThemeMode = 'winter-nordic' | 'glacier-light' | 'midnight-aurora';

const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  'winter-nordic': 'glacier-light',
  'glacier-light': 'midnight-aurora',
  'midnight-aurora': 'winter-nordic',
};

interface ThemeState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  /** Steps to the next theme in the cycle. */
  cycleTheme: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: 'winter-nordic',
  setTheme: (theme: ThemeMode) => {
    document.documentElement.setAttribute('data-theme', theme);
    set({ theme });
  },
  cycleTheme: () => get().setTheme(NEXT_THEME[get().theme]),
}));
