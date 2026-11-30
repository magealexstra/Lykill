/**
 * The drawn key models' colour palette: the cap-body, emissive, legend and Assign-role colours are
 * named tokens in `tokens.css` (`--key-*`), never literals in a component. three.js materials cannot
 * resolve `var(...)`, so this hook reads each token's colour string off `document.documentElement` with
 * `getComputedStyle`. A token `tokens.css` does not define is refused, named.
 *
 * The `--key-*` tokens are fixed values, but the hook re-reads on every theme change (`useThemeStore`'s `theme`),
 * so a theme-scoped token needs no change here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useState } from 'react';
import { useThemeStore } from '@/stores/themeStore';

export interface KeyPaletteTokens {
  selected: string;
  selectedEmissive: string;
  colliding: string;
  collidingEmissive: string;
  deficit: string;
  deficitLegend: string;
  thinWeb: string;
  thumb: string;
  default: string;
  legend: string;
  assignArmed: string;
  assignAssigned: string;
  assignHome: string;
  assignPrimary: string;
  assignLegend: string;
  /** The one part material's colour (`--key-part`). */
  part: string;
}

/** A CSS custom property on the document root as a colour string three.js and DOM style props can consume; a
 * token the stylesheet does not define is refused. */
function readCssColor(varName: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (!value) throw new Error(`the colour token ${varName} is not defined (tokens.css)`);
  return value;
}

function resolveKeyPaletteTokens(): KeyPaletteTokens {
  return {
    selected: readCssColor('--key-selected'),
    selectedEmissive: readCssColor('--key-selected-emissive'),
    colliding: readCssColor('--key-colliding'),
    collidingEmissive: readCssColor('--key-colliding-emissive'),
    deficit: readCssColor('--key-deficit'),
    deficitLegend: readCssColor('--key-deficit-legend'),
    thinWeb: readCssColor('--key-thin-web'),
    thumb: readCssColor('--key-thumb'),
    default: readCssColor('--key-default'),
    legend: readCssColor('--key-legend'),
    assignArmed: readCssColor('--key-assign-armed'),
    assignAssigned: readCssColor('--key-assign-assigned'),
    assignHome: readCssColor('--key-assign-home'),
    assignPrimary: readCssColor('--key-assign-primary'),
    assignLegend: readCssColor('--key-assign-legend'),
    part: readCssColor('--key-part'),
  };
}

/** The `--key-*` palette, read on the first render and again on every theme change. */
export function useKeyPaletteTokens(): KeyPaletteTokens {
  const theme = useThemeStore((s) => s.theme);
  const [tokens, setTokens] = useState<KeyPaletteTokens>(resolveKeyPaletteTokens);

  useEffect(() => {
    setTokens(resolveKeyPaletteTokens());
  }, [theme]);

  return tokens;
}
