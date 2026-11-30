/**
 * The typing layouts: languages (the characters a host prints), arrangements (the
 * order the keys are laid in), and the layout assigner that lays a pair of them on a board's keymap. The keymap holds
 * the pair; nothing else in the app does.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { TYPING_LANGUAGES } from './layouts.languages';
export {
  arrangementsOf, findLanguage, keymapKeycaps, keymapLayoutIds, keymapLayoutName, keymapLayoutProblem, keymapPositionKeys,
  keymapWithLayout, layoutChoiceRewrites, shiftedCharacterOf, type KeymapKeycaps,
} from './layouts.keymap';
