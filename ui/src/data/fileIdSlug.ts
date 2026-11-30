/**
 * A saved file's id from the name a person gives it: the ASCII kebab-case slug a thumb cluster's folder and a skra's
 * file are named by. Shared by the app (to tell a name is taken before the request) and the dev-server endpoints
 * (`vite.boardWrite`, `vite.skraWrite`), so it imports nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A file id: lowercase ASCII letters, digits and hyphens, 1 to 64 characters, not starting with a hyphen. */
export const FILE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** The id a name gives: accents dropped, lowercased, every other run of characters one hyphen. Empty when nothing is left. */
export function fileIdOf(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u{300}-\u{36f}]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 64)
    .replace(/-+$/, '');
}
