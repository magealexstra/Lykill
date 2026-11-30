/**
 * clearanceReading.ts -- THE ONE READING of a measured clearance or thickness against its minimum: to 0.1 mm, because the
 * boards are printed and a difference under it is one the print cannot show. A leaf file, so the bar's checks, the welled
 * build's reported lines and plate:check all decide by the same helper.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';

/** A clearance or thickness is read to this, mm, before it is compared with what it is held to. */
const CLEARANCE_READING_MM = 0.1;

/**
 * Whether `measuredMm` falls short of `minimumMm` as the check reads it: the difference, read to `CLEARANCE_READING_MM`,
 * is under zero. For a minimum on the reading (the buffer, 0.5) this is the measure read to 0.1 mm against the minimum
 * (0.4999 reads 0.5 and passes, 0.44 reads 0.4 and falls short); a figure that sits anywhere between readings, a stock
 * pair held to its gap in the file, gets the same half a reading either side.
 */
export const clearanceReadsShort = (measuredMm: number, minimumMm: number): boolean =>
  Math.round((measuredMm - minimumMm) / CLEARANCE_READING_MM) < 0;

/** Whether `measuredMm`, held to stand at `targetMm` itself (neither under nor over), misses it as the check reads it:
 * the difference, read to `CLEARANCE_READING_MM`, is not zero. A figure that is no number misses. */
export const clearanceReadsOff = (measuredMm: number, targetMm: number): boolean =>
  Math.round((measuredMm - targetMm) / CLEARANCE_READING_MM) !== 0;

/** A clearance as the check reads it: to the nearest `CLEARANCE_READING_MM`. */
export const readClearanceMm = (mm: number): number => Math.round(mm / CLEARANCE_READING_MM) * CLEARANCE_READING_MM;

/** Whether a plate web `webMm` thick falls short of the web minimum, as the bar reads it (`clearanceReadsShort`). */
export const webReadsShort = (webMm: number): boolean => clearanceReadsShort(webMm, SOCKET_WEB_MIN_MM);
