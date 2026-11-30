/**
 * The one function that makes a peripheral catalog entry from a part's folder under `assets/peripherals/`, and the
 * walk that finds the part folders. A part folder is a directory holding at least one model, layout or metadata file
 * and no part folder below it, or one that declares a part (its sockets' folders below it). Category, family and variant come from its path; the primary model is `model.glb`,
 * else the first GLB by name; `dimensions.json` and the `info.md` fields (title,
 * author, license) fill the rest. A `part` block in `dimensions.json` is checked whole
 * (`vite.peripheralCatalog.part.ts`) and the entry carries it apart from the rest of the file; a block that is not whole
 * leaves the folder an entry with no part, the reason carried (`partLeftOut`) and printed by the build (`makeCatalog`). A
 * `thumb` naming a file the folder does not hold costs only the image: the part is kept with no `thumb`, and the missing
 * file is carried (`partThumbsMissing`) and printed the same way; so is a box clearance or a cut rounding the part leaves
 * undeclared (`partFiguresMissing`, set by `checkPartCatalog`): the part is kept.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import fs from 'fs';
import path from 'path';
import type { PeripheralCatalogEntry } from '../src/data/peripheralCatalog';
import { checkPartCatalog, readPart } from './vite.peripheralCatalog.part';

const PART_FILE = /\.(json|yaml|yml|kicad_pcb|step|stp|stl|scad|glb|gltf|dxf|md)$/i;
const TITLE_PREFIXES = ['Component:', 'Keyboard:', 'Module:'];

const isHidden = (name: string): boolean => name.startsWith('.') || name.startsWith('_');

function listDir(dir: string): { files: string[]; subdirs: string[] } {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return {
    files: entries.filter((e) => e.isFile()).map((e) => e.name).sort(),
    subdirs: entries.filter((e) => e.isDirectory() && !isHidden(e.name)).map((e) => e.name).sort(),
  };
}

/** Whether the folder's `dimensions.json` declares a `part` block. */
function declaresPart(dir: string): boolean {
  return Object.prototype.hasOwnProperty.call(readDimensions(path.join(dir, 'dimensions.json')), 'part');
}

/** A part folder: it holds a part file, and no part folder below it unless it declares a part itself (a part's folder
 * holds its sockets' folders, each a part folder of its own: the rotary parts'). */
function isPartFolder(dir: string): boolean {
  const { files, subdirs } = listDir(dir);
  if (!files.some((f) => PART_FILE.test(f))) return false;
  return declaresPart(dir) || !subdirs.some((d) => isPartFolder(path.join(dir, d)));
}

/** The relative paths (posix) of every part folder under `peripheralsDir`, sorted. */
function findPartFolders(peripheralsDir: string): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    if (dir !== peripheralsDir && isPartFolder(dir)) found.push(path.relative(peripheralsDir, dir).split(path.sep).join('/'));
    for (const d of listDir(dir).subdirs) walk(path.join(dir, d));
  };
  for (const category of listDir(peripheralsDir).subdirs) walk(path.join(peripheralsDir, category));
  return found.sort();
}

/** The value after the label of a `- **Label:** value` line. */
function fieldValue(line: string): string {
  return line.replace(/^[-\s*]*[A-Za-z0-9\s/]+[:*]+\s*/, '').trim();
}

function readInfo(file: string): { title: string; author: string; license: string } {
  // A part with no author or licence line says so in the picker; nothing is assumed open.
  const info = { title: '', author: 'not recorded', license: 'not recorded' };
  if (!fs.existsSync(file)) return info;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    const lower = line.toLowerCase();
    if (line.startsWith('# ') && info.title === '') {
      let title = line.replaceAll('# ', '').trim();
      for (const prefix of TITLE_PREFIXES) if (title.startsWith(prefix)) title = title.slice(prefix.length).trim();
      info.title = title;
    } else if (lower.startsWith('- **author') || lower.startsWith('- author')) {
      info.author = fieldValue(line);
    } else if (lower.startsWith('- **license') || lower.startsWith('- license')) {
      info.license = fieldValue(line);
    }
  }
  return info;
}

function readDimensions(file: string): Record<string, unknown> {
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
}

/** The part's main model among `files` (all of one kind, sorted): `model.<ext>`, else the first. */
function primaryModel(files: string[], ext: string): string {
  return files.find((f) => f.toLowerCase() === `model.${ext}`) ?? files[0] ?? '';
}

function taxonomy(relPath: string): { category: string; family: string; variant: string } {
  const parts = relPath.split('/');
  const variant = parts[parts.length - 1];
  return { category: parts[0], family: parts.length === 2 ? variant : parts.slice(1, -1).join('_'), variant };
}

/** The folder name as words: `-` and `_` to spaces, each run of letters capitalised. */
function titleCase(name: string): string {
  return name
    .replace(/[-_]/g, ' ')
    .toLowerCase()
    .replace(/(^|[^a-z])([a-z])/g, (_m, lead: string, letter: string) => lead + letter.toUpperCase());
}

/** The catalog entry of the part folder `<peripheralsDir>/<relPath>`. */
function makeCatalogEntry(peripheralsDir: string, relPath: string): PeripheralCatalogEntry {
  const dir = path.join(peripheralsDir, relPath);
  const { category, family, variant } = taxonomy(relPath);
  const id = relPath.replaceAll('/', '-');
  const { part: rawPart, ...dimensions } = readDimensions(path.join(dir, 'dimensions.json'));
  const { part, thumbsMissing, leftOut } = readPart(peripheralsDir, relPath, rawPart);
  const info = readInfo(path.join(dir, 'info.md'));
  const { files } = listDir(dir);
  const withExt = (...exts: string[]): string[] => files.filter((f) => exts.some((e) => f.toLowerCase().endsWith(e)));
  const glbs = withExt('.glb', '.gltf');
  const base = `assets/peripherals/${relPath}/`;
  const glb = primaryModel(glbs, 'glb');
  return {
    id,
    name: (dimensions.name as string | undefined) || info.title || titleCase(variant),
    category,
    family,
    variant,
    relPath,
    glbPath: glb ? `/${base}${glb}` : '',
    thumbPath: files.includes('thumb.png') ? `/${base}thumb.png` : '',
    glbPaths: glbs.map((f) => `/${base}${f}`),
    dimensions,
    ...(part ? { part } : {}),
    ...(leftOut ? { partLeftOut: leftOut } : {}),
    ...(thumbsMissing.length > 0 ? { partThumbsMissing: thumbsMissing } : {}),
    author: info.author,
    license: info.license,
  };
}

/** Every part's entry under `peripheralsDir`, keyed by relative path and in that order. */
export function makeCatalog(peripheralsDir: string): Record<string, PeripheralCatalogEntry> {
  const catalog: Record<string, PeripheralCatalogEntry> = {};
  for (const relPath of findPartFolders(peripheralsDir)) catalog[relPath] = makeCatalogEntry(peripheralsDir, relPath);
  checkPartCatalog(catalog);
  // A folder left out, a thumbnail missing and a figure a part leaves undeclared are named, one line each, where the build is seen.
  for (const entry of Object.values(catalog)) {
    if (entry.partLeftOut) console.warn(`peripheral catalog: part left out: ${entry.partLeftOut}`);
    for (const line of entry.partThumbsMissing ?? []) console.warn(`peripheral catalog: thumbnail missing: ${line}`);
    for (const line of entry.partFiguresMissing ?? []) console.warn(`peripheral catalog: figure missing: ${line}`);
  }
  return catalog;
}
