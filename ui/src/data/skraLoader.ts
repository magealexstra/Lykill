/**
 * The skra files (`types/lykillSkra.ts`): every `assets/skra/<id>-lykill-skra.json`, the three presets and every
 * personal profile alike, read by one eager glob that Vite expands when it transforms this module (the dev server and
 * the build both read `assets/` this way), checked by `skraLoader.validation.ts`, listed and loaded by id. A file's
 * id is its name's slug (`fileIdOf`): a file whose name gives another id than its file's is refused by name.
 *
 * The files are small, and the presets are read at module load (the hand presets, the thumb's references), so they are
 * read eagerly. A personal file that fails the check is left out of the list and named (`invalidSkraFiles`); a preset
 * that fails it stops the app at load, since nothing can be posed without them.
 *
 * A profile saved or loaded this session (`registerSkra`, `registerLoadedSkra`) joins the records at once, for the
 * session: the dev server serves no hot updates, so the glob sees a saved file only at the next page load.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SKRA_FILE_SUFFIX, type LykillSkra } from '@/types/lykillSkra';
import { nextFreeId, besideNumberOf } from '@/services/projectFileService.kinds';
import { validateSkra } from './skraLoader.validation';
import { isSkraPresetId, SKRA_PRESET_IDS } from './skraLoader.presets';
import { FILE_ID_PATTERN, fileIdOf } from './fileIdSlug';

const skraModules = import.meta.glob('../../../assets/skra/*-lykill-skra.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

/** A skra file that failed the check and is left out of the list: its id and why. */
export interface InvalidSkraFile {
  id: string;
  reason: string;
}

const fileNameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

const idOfFileName = (fileName: string): string => fileName.slice(0, -SKRA_FILE_SUFFIX.length);

function readSkraFiles(): { valid: Map<string, LykillSkra>; invalid: InvalidSkraFile[] } {
  const valid = new Map<string, LykillSkra>();
  const invalid: InvalidSkraFile[] = [];
  for (const [path, module] of Object.entries(skraModules)) {
    const fileName = fileNameOf(path);
    const id = idOfFileName(fileName);
    try {
      const skra = validateSkra(module.default, fileName);
      if (fileIdOf(skra.name) !== id) {
        throw new Error(`${fileName}: name: "${skra.name}" gives the id ${fileIdOf(skra.name)}, not the file's ${id}`);
      }
      valid.set(id, skra);
    } catch (err) {
      if (isSkraPresetId(id)) throw err;
      invalid.push({ id, reason: err instanceof Error ? err.message : String(err) });
    }
  }
  for (const id of SKRA_PRESET_IDS) {
    if (!valid.has(id)) throw new Error(`assets/skra/${id}${SKRA_FILE_SUFFIX}: the ${id} preset is missing.`);
  }
  return { valid, invalid };
}

const read = readSkraFiles();
const skras = read.valid;
const invalidFiles = read.invalid;

/** Raised by one at every profile saved or loaded this session; what a list that follows the profiles re-reads on. */
let skrasVersion = 0;
const skrasListeners = new Set<() => void>();

/** Called whenever a profile is saved or loaded; returns the unsubscribe. */
export function subscribeSkras(listener: () => void): () => void {
  skrasListeners.add(listener);
  return () => skrasListeners.delete(listener);
}

/** The profiles' version (for `useSyncExternalStore` with `subscribeSkras`). */
export const readSkrasVersion = (): number => skrasVersion;

/** The words of an id, each capitalised (`mary-ann` reads Mary Ann): the name shown for an id no profile here has. */
const idWords = (id: string): string =>
  id.split('-').filter(Boolean).map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

/** The shown name of profile `id`: its file's name; for an id no profile here has (a project's), the id's words. */
export const skraNameOf = (id: string): string => skras.get(id)?.name ?? idWords(id);

/** One profile as the hand size selector lists it. */
export interface SkraListing {
  id: string;
  name: string;
  preset: boolean;
}

/** The presets (Small, Medium, Large), then every personal profile by name. */
export function listSkras(): SkraListing[] {
  const personal = [...skras.keys()]
    .filter((id) => !isSkraPresetId(id))
    .map((id) => ({ id, name: skraNameOf(id), preset: false }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...SKRA_PRESET_IDS.map((id) => ({ id, name: skraNameOf(id), preset: true })), ...personal];
}

/** The personal skra files left out of the list for failing the check. */
export const invalidSkraFiles = (): readonly InvalidSkraFile[] => invalidFiles;

/** Is there a profile `id`? */
export const hasSkra = (id: string): boolean => skras.has(id);

/** The profile `id`, as a fresh copy the caller may change. Throws when there is none. */
export function loadSkra(id: string): LykillSkra {
  const skra = skras.get(id);
  if (!skra) throw new Error(`No skra profile ${id}.`);
  return structuredClone(skra);
}

/** A profile joined to the records at once, under `id`: one just written to `assets/skra/<id>-lykill-skra.json`, or
 * one made in the site version. */
export function registerSkra(id: string, skra: LykillSkra): void {
  skras.set(id, structuredClone(skra));
  skrasVersion += 1;
  skrasListeners.forEach((listener) => listener());
}

/**
 * A hand profile file Load opened (`raw`, the file `fileName`'s content), checked whole and registered for the
 * session. Its id is its name's slug; an id the app has loads beside, under the next free id (`large-2`), its name
 * given the same number (`Large 2`) so the list tells the two apart. Throws, naming the file, for a file that fails the
 * check or a name with no letter or digit.
 */
export function registerLoadedSkra(raw: unknown, fileName: string): { id: string; name: string } {
  const skra = validateSkra(raw, fileName);
  const base = fileIdOf(skra.name.trim());
  if (!FILE_ID_PATTERN.test(base)) throw new Error(`${fileName}: name: "${skra.name}" needs at least one letter or digit.`);
  const id = nextFreeId(base, hasSkra);
  const number = besideNumberOf(base, id);
  const name = number === null ? skra.name.trim() : `${skra.name.trim()} ${number}`;
  registerSkra(id, { ...skra, name });
  return { id, name };
}
