/**
 * layouts.userChoice -- the layout the user types on, chosen in the Options menu (the Keyboard page) and saved with
 * the project. It is the user's, not the board's: it never lands in a keymap. The viewport's step keys read through it
 * where it is set (`viewport/hotkeyBindings.ts`).
 *
 * The choice is one id naming a language and one of its arrangements. `null` is "the board's": the shown keymap's
 * layout. An id no layout has (a layout the app dropped) is not a choice: it reads as `null`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillKeymap } from '@/types/lykillBoard';
import { TYPING_LANGUAGES } from './layouts.languages';
import { arrangementsOf, keymapLayoutName } from './layouts.keymap';

/** One layout the user can type on: its id, its name as the layout badge names it, and the language it belongs to. */
export interface UserLayoutEntry {
  id: string;
  name: string;
  languageId: string;
  languageName: string;
  arrangementId: string;
  /** The arrangement's own name, what a row under its language's heading shows. */
  arrangementName: string;
}

/** The id of the layout of `arrangement` in `language`. */
const idOf = (language: string, arrangement: string): string => `${language}:${arrangement}`;

/** A keymap that names only a layout: what the step keys read in place of the shown keymap's. */
const layoutKeymap = (language: string, arrangement: string): LykillKeymap => ({
  sourceFormat: 'qmk', layers: [], language, arrangement,
});

let entries: readonly UserLayoutEntry[] | null = null;

/** Every layout the user can choose, the languages in the app's order, each with its arrangements. */
export function userLayoutEntries(): readonly UserLayoutEntry[] {
  entries ??= TYPING_LANGUAGES.flatMap((language) => arrangementsOf(language).map((arrangement) => ({
    id: idOf(language.id, arrangement.id),
    name: keymapLayoutName(layoutKeymap(language.id, arrangement.id)) ?? `${language.name}, ${arrangement.name}`,
    languageId: language.id,
    languageName: language.name,
    arrangementId: arrangement.id,
    arrangementName: arrangement.name,
  })));
  return entries;
}

/** The entry of the layout `id` names, or undefined when no layout has it. */
const entryOf = (id: unknown): UserLayoutEntry | undefined => userLayoutEntries().find((entry) => entry.id === id);

/** `id` when it names a layout the app has; else `null`, the board's (an unknown or missing id is not a choice). */
export function knownUserLayout(id: unknown): string | null {
  return entryOf(id)?.id ?? null;
}

/** The keymap that names the user's layout `id`, or undefined when `id` is not a layout the app has. */
export function userLayoutKeymap(id: string | null | undefined): LykillKeymap | undefined {
  const entry = entryOf(id);
  return entry ? layoutKeymap(entry.languageId, entry.arrangementId) : undefined;
}
