/**
 * KeymapOverlay.info -- the overlay's descriptions, shown by their InfoPopovers.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

const KEPT_ONLY_BY = __LYKILL_SITE__
  ? 'the edits reach a file only through Export board file.'
  : 'the board\'s file changes only on Save.';

export const OVERLAY_INFO =
  'Assign a key to a keycap. Click a key here to pick it: the window shrinks to its header so the board is free, and the pick stays while it is shrunk. Then click the keycap on the board: its legend becomes that key and the board keeps the key for that switch. Every edit here is a step of the board\'s undo (Ctrl+Z), and Reset Board drops them; ' +
  KEPT_ONLY_BY +
  ' Every assignment drops the pick, so the next keycap takes a new pick; Escape or closing this window drops it too. A key that carries arguments already in the keymap (a layer tap, a mod-tap, a modifier wrapper) prints on its keycap as it is; it can be replaced by a key picked here, and cannot be entered here. Click the shrunk header to bring the window back. An edit is for one keycap only and is never mirrored to the other half. The first tab is a 100% board, its letters and punctuation placed where the chosen layout puts them; the other tabs hold the more common keys besides: more basic keys, the US shifted symbols, media and system keys, and the layer keys by name. Under the keys, the legend says what each non-standard key does. The Language and Layout dropdowns at the top left lay a typing layout on the keymap, or convert it to another.';

export const LANGUAGE_INFO =
  "The language the keymap is written for: the characters its keys print on the keycaps and on this window's keys (the accents and the language's own keys, Z on the key a US board calls Y in German). On a board with no keymap, choosing one lays a keymap of that language in its standard layout on every key that has a typing position (from the board's finger assignment). On a keymap that names no language yet, the choice says what the keymap is and rewrites nothing. On a keymap that names its layout, another language converts the keys, after Convert.";

export const ARRANGEMENT_INFO =
  "The order the keymap's keys are laid in: the language's own layouts first (QWERTZ, AZERTY, JCUKEN), then, for a Latin-script language, the Latin arrangements (QWERTY, Colemak, Dvorak, Workman and the rest). A Latin arrangement moves the Latin letters and the punctuation it places; the language's own characters (umlauts, sharp s, dead keys) keep their places. On a keymap that names no layout yet, the choice says how its keys are laid and rewrites none; the keys with no binding take the layout's. On a keymap that names its layout, another converts it after Convert: each key the old layout places becomes the key the new one places there, a tap-hold's tap key with it; keys assigned by hand, modifiers, layer keys and shortcuts stay.";

export const SEARCH_INFO =
  'Type a name, or the character a key prints in the keymap\'s language, to light the matching keys with a green border. The text matches the start of a key name or of any word in it, so "e" lights Enter, E, Equals, End and Esc, and fewer keys light as you type on. When the closest match is on another tab, that tab opens. A tab holding a match is marked green.';

export const LEGEND_INFO =
  'What the non-standard keys on this tab do. The standard keys (letters, digits, punctuation) are not listed.';

export const KEYMAP_BUTTON_INFO =
  "Opens the keymap window over the board: the keys a keycap can carry, on a 100% board and its tabs. Click a key, then click a keycap on the board to give that switch the key; search lights the matching keys, and the window's header chooses the language and the layout. It opens alone, the Edit menu stays as it is, and it closes by its X. " + (__LYKILL_SITE__ ? 'Export board file carries the keymap as it stands.' : 'Save and Save As write the keymap as it stands.');

export const HOMING_BUTTON_INFO =
  "Opens the Assign panel in this menu's place: the finger columns, thumb rows, primary thumb and home keys of the open board's switches, with the checks. It opens alone, and closes by its X or by the edit crumb at its top. " + (__LYKILL_SITE__ ? 'Export board file carries the assignment as it stands, complete or not' : 'Save and Save As write the assignment as it stands, complete or not') + "; the panel's checks are guidance, and Welled and the thumb swap ask for a complete one.";
