/**
 * wrappedDeg -- a turn in degrees as the shortest equal turn. The one definition: a leaf, so the stores, the data
 * readers and the viewport read it without reading each other.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** An angle in degrees brought into (-180, 180] (180 itself stays 180). */
export function wrappedDeg(deg: number): number {
  const turn = ((((deg + 180) % 360) + 360) % 360) - 180;
  return turn === -180 ? 180 : turn;
}
