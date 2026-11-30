/**
 * A colour token of `tokens.css` read off the document root as a hex string, for the materials three.js draws
 * (it cannot resolve `var(...)`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

const HEX_RGB = /^#[0-9a-fA-F]{6}$/;

/** A token's colour out of the document root, as `#rrggbb`. A value that is not a six-digit hex colour throws. */
export function readGraphToken(token: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  if (!HEX_RGB.test(value)) throw new Error(`Colour token ${token} is not a six-digit hex colour: '${value}'`);
  return value;
}
