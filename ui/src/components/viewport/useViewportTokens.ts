/**
 * The viewport's fixed colours: the scene's background and lighting (`--viewport-*`), in the fixed block at the
 * end of `tokens.css`. The textures' colours (`--texture-*`) are read by `caseMaterials.ts`.
 *
 * three.js cannot resolve `var(...)`, so each token is read once out of the document root as a colour
 * string, the way `keyModels.paletteTokens.ts` reads the `--key-*` palette. These tokens are not theme-scoped,
 * so the read happens once, at the first render, and never again.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useState } from 'react';

export interface ViewportTokens {
  background: string;
  /** The ambient light and the hemisphere light's sky. */
  light: string;
  /** The hemisphere light's ground. */
  ground: string;
}

/** A token's colour string; 'white' only where there is no document (a non-browser render). */
function readToken(varName: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'white';
  const value = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return value || 'white';
}

function resolveViewportTokens(): ViewportTokens {
  return {
    background: readToken('--viewport-background'),
    light: readToken('--viewport-light'),
    ground: readToken('--viewport-ground'),
  };
}

export interface PcbZoneTokens {
  marked: string;
  faint: string;
  selected: string;
  /** The items' colours in Markup (`--pcb-item-*`), by kind. */
  pad: string;
  through: string;
  hole: string;
}

function resolvePcbZoneTokens(): PcbZoneTokens {
  return {
    marked: readToken('--pcb-zone-marked'),
    faint: readToken('--pcb-zone-faint'),
    selected: readToken('--pcb-zone-selected'),
    pad: readToken('--pcb-item-pad'),
    through: readToken('--pcb-item-through'),
    hole: readToken('--pcb-item-hole'),
  };
}

/** The `--pcb-zone-*` and `--pcb-item-*` colours of the marks and the items over a PCB's model. */
export function usePcbZoneTokens(): PcbZoneTokens {
  const [tokens] = useState<PcbZoneTokens>(resolvePcbZoneTokens);
  return tokens;
}

/** The scene's `--viewport-*` colours. */
export function useViewportTokens(): ViewportTokens {
  const [tokens] = useState<ViewportTokens>(resolveViewportTokens);
  return tokens;
}
