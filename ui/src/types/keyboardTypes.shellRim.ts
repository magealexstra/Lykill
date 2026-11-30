/**
 * keyboardTypes.shellRim.ts -- the rim thickness's store field, read by the core state type and the rim rule
 * (`components/viewport/shell/shellRim/shellRim.taper.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/**
 * The store field both engines read (`KeyboardState.rimThicknessMm`, persisted). `null`: the engine's
 * own default (`rimThicknessDefaultMm`); a number: the user's rim thickness, mm, for whichever engine
 * builds the board. One field, so a board switched between engines keeps the user's value, and an
 * untouched board keeps each engine's default.
 */
export interface ShellRimStoreFields {
  rimThicknessMm: number | null;
}
