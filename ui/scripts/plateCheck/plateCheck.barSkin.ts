/**
 * plateCheck.barSkin.ts -- the whole skin of Square the Top's bars as plate:check prints it: the plate's own reading of
 * each bar's skin and each step's as built (`SculptedCoarseShell.barSkins`, `barSkinReadings`), the least true gap
 * between its top and bottom sheets and where (the frame the plate is built in, the hand's), against the web minimum.
 * The same reading the bar is told of, so the two give one figure.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import { SOCKET_WEB_MIN_MM } from '@/components/viewport/shell/socketSolid/socketSolid.webMin';
import { webReadsShort } from '@/components/viewport/validation/clearanceReading';
import type { BarSkinReading } from '@/components/viewport/sculpted/sculptedPlate/sculptedPlate.square.skin';

/** The bars' skin line (null with no bar): each skin's least web and where, and whether it stands under the web
 * minimum. */
export function barSkinLine(skins: readonly BarSkinReading[]): string | null {
  if (!skins.length) return null;
  const f = (p: Vec3): string => `(${p.map((x) => x.toFixed(1)).join(', ')})`;
  const under = skins.filter((r) => webReadsShort(r.mm));
  return `bars' skin (true gap between its sheets, the plate's frame): ${under.length ? `UNDER the ${SOCKET_WEB_MIN_MM.toFixed(2)} mm web minimum at ${under.length}` : 'every one at the web minimum or more'}; `
    + skins.map((r) => `${r.name} ${Number.isFinite(r.mm) ? `${r.mm.toFixed(3)} mm at ${f(r.at)}` : 'no sheets'}`).join(', ');
}
