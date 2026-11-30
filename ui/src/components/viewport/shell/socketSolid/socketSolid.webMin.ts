/**
 * The minimum plate web between two socket cutouts, in a leaf file of its own so the key solver
 * (`boardWellPose`) and the validation (`validation/throatVerification.ts`) both read it and neither
 * imports the other.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** Minimum structural plate web between two adjacent socket cutouts, mm: one number for every switch. The key
 * solver spaces columns to it (`boardWellPose.columns.ts`, which re-exports it) and the validation's throat
 * check warns below it. */
export const SOCKET_WEB_MIN_MM = 1.2;
