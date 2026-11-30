/**
 * flatEdits.gizmoColors.ts -- the edit gizmos' colours: the `--gizmo-*` set in the fixed block of `tokens.css`.
 *
 * One set in every theme and every tab: a gizmo never takes a theme's or a tab's tone, but for the three tones of a
 * hole's dot (`toneClean`, `toneCaution`, `toneBlocking`), the collisions bar's own sage, aurora and coral. three.js
 * materials cannot resolve `var(...)`, so the tokens are read out of the document, the way `useViewportTokens.ts` reads
 * the viewport's fixed colours.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useThemeStore } from '@/stores/themeStore';

export interface EditGizmoColors {
  /** A plate outline dot and the plate loop line. */
  plate: string;
  /** A wall-bottom dot and its loop line. */
  wallBottom: string;
  selected: string;
  hovered: string;
  /** A screw hole whose slide a socket stopped, or whose slide was refused. */
  rejected: string;
  /** A faceplate screw hole (the Plate tab's set). */
  screw: string;
  /** A baseplate screw hole (the Base tab's set): its own tint, so the two sets tell apart. */
  baseplateScrew: string;
  magnet: string;
  /** A foot the user moves: a placed foot or a mount leg. */
  foot: string;
  /** A hole's dot with no line in the collisions bar: the bar's verified green. */
  toneClean: string;
  /** A hole's dot with a caution line in the bar: the bar's caution tone. */
  toneCaution: string;
  /** A hole's dot with a blocking line in the bar: the bar's blocking tone. */
  toneBlocking: string;
}

function readToken(name: string): string {
  if (typeof document === 'undefined') return 'white';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'white';
}

const resolveColors = (): EditGizmoColors => ({
  plate: readToken('--gizmo-plate'),
  wallBottom: readToken('--gizmo-wall-bottom'),
  selected: readToken('--gizmo-selected'),
  hovered: readToken('--gizmo-hovered'),
  rejected: readToken('--gizmo-rejected'),
  screw: readToken('--gizmo-screw'),
  baseplateScrew: readToken('--gizmo-baseplate-screw'),
  magnet: readToken('--gizmo-magnet'),
  foot: readToken('--gizmo-foot'),
  toneClean: readToken('--nordic-sage'),
  toneCaution: readToken('--nordic-aurora'),
  toneBlocking: readToken('--nordic-coral'),
});

/** The set is read again when the theme changes, since the three tones are the bar's own and follow the theme; the
 * `--gizmo-*` tokens are fixed and read the same. */
export function useEditGizmoColors(): EditGizmoColors {
  const theme = useThemeStore((s) => s.theme);
  // The theme is the trigger: the tokens are read off the document it sets.
  return useMemo(resolveColors, [theme]);
}
