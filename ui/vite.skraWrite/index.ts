/**
 * The dev server's skra write endpoint: the one path the hand measurement window's Save writes a profile through. Dev
 * only: a production build has no server to answer it.
 *
 *   POST /api/skra-write/save   { name, skra, overwrite? }
 *                               writes assets/skra/<id>-lykill-skra.json, the id the ASCII kebab-case slug of the name
 *                               (`data/fileIdSlug.ts`), the record checked by the loader's own rule
 *                               (`skraLoader.validation.ts`) and written whole, every field present (null where not set),
 *                               2-space JSON
 *
 * A preset's id (`small`, `medium`, `large`) is refused: a preset is never written over, and saving with one selected
 * makes a personal profile. A taken id is refused (409) unless the request says `overwrite: true`; nothing is deleted.
 * The reply names the id and the file. The app joins the saved record to its list at once (`registerSkra`); the cached
 * transforms are dropped so the next page load's glob reads the file too.
 *
 * Safety: writes land only under `assets/skra/`. The http helpers and the guards are the board write endpoint's
 * (`vite.boardWrite`).
 */

export { registerSkraWrite } from './vite.skraWrite.register';
