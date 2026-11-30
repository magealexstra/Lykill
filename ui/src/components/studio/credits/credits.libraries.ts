/**
 * What `vite.notices.ts` makes and the Credits and licenses window reads, shared by the two so they cannot differ: the
 * library list the build writes (the shape of `third-party-notices.json` and the two files' names), and the shapes of
 * `virtual:asset-credits` (the font folders with their license texts, and Lykill's own license file). Types and
 * constants only: the build's side imports this file.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The full texts: every package and its license files, at the site's root. */
export const NOTICES_TEXT_FILE = 'third-party-notices.txt';
/** The list, at the site's root. */
export const NOTICES_LIST_FILE = 'third-party-notices.json';

/** One package the build carries. */
export interface LibraryNotice {
  name: string;
  version: string;
  /** The license its `package.json` states; '' where it states none. */
  license: string;
  /** Its repository or homepage; '' where its `package.json` gives neither. */
  url: string;
  /** The license and notice files found in its package, by name; empty where none was found. */
  licenseFiles: string[];
  /** How it reaches the build when not as a module of a chunk; '' for a bundled module. */
  shippedAs: string;
}

export interface LibraryNoticeList {
  /** The file of the full texts, beside the list. */
  textFile: string;
  libraries: LibraryNotice[];
}

/** One license text read from a folder: the file's name and what it says. */
export interface LicenseText {
  file: string;
  text: string;
}

/** One font folder under `assets/fonts/`, as `virtual:asset-credits` gives it: the folder, the font files in it and
 * every license text beside them (none where the folder holds none). */
export interface FontCredit {
  folder: string;
  fontFiles: string[];
  licenses: LicenseText[];
}
