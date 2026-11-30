/**
 * The credits, read from the records of what ships; nothing here is typed in by hand, so the window cannot differ from
 * the files:
 * - the boards from the board index (`virtual:board-index`: each board file's name and `catalog` block);
 * - the parts and the keycaps from the peripheral catalog (each part folder's `info.md`: title, author, license), only
 *   the entries that ship a model (a part with none ships nothing of anyone's);
 * - the fonts and Lykill's own license from `virtual:asset-credits` (the license texts in the font folders and at the
 *   repository's root).
 *
 * A record that leaves out an author or a license, or writes "not recorded", is a gap: it is kept and marked, never
 * dropped. The one judgement made here is whose a part is: an entry whose author line is the project author's name
 * alone (`OWN_AUTHOR`, with or without a note in brackets) is Lykill's own and is summed up; every other entry,
 * a shared credit among them, gets its row.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { boardIndex } from 'virtual:board-index';
import { fontCredits, ownLicense } from 'virtual:asset-credits';
import { PERIPHERAL_LIST } from '@/data/peripheralCatalog';
import type { FontCredit, LicenseText } from './credits.libraries';

/** What stands in a row for a field its record leaves empty. */
export const NOT_RECORDED = 'not recorded';

/** Whether a record's field says nothing: empty, or "not recorded" in its own words. */
export const isGap = (value: string): boolean => value.trim() === '' || /^not recorded/i.test(value.trim());

/** Whether a record's line admits a gap anywhere in it: empty, or "not recorded" said of any part of what it names. */
const admitsGap = (value: string): boolean => value.trim() === '' || /not recorded/i.test(value);

/** The project author as the records name him in an author line. */
const OWN_AUTHOR = /^Mage(\s*\([^)]*\))?$/;
const isOwnAuthor = (author: string): boolean => OWN_AUTHOR.test(author.trim());

export interface BoardCreditRow {
  id: string;
  name: string;
  author: string;
  license: string;
  repoUrl: string;
  commitSha: string;
  /** The author or the license is a gap. */
  gap: boolean;
}

function boardRowsOf(tier: string): BoardCreditRow[] {
  return boardIndex
    .filter((b) => b.tier === tier)
    .map((b) => ({ id: b.id, ...b.credit, gap: admitsGap(b.credit.author) || admitsGap(b.credit.license) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The PCB boards: each ships its PCB's meshes. */
export const PCB_BOARD_ROWS: BoardCreditRow[] = boardRowsOf('pcbs');
/** The layout boards: each ships its key positions and keymap. */
export const LAYOUT_BOARD_ROWS: BoardCreditRow[] = boardRowsOf('layouts');

export interface PartCreditRow {
  id: string;
  name: string;
  category: string;
  author: string;
  license: string;
  /** How many model files the entry ships. */
  models: number;
  gap: boolean;
}

const KEYCAP_CATEGORY = 'keycaps';

const SHIPPED_PART_ROWS: PartCreditRow[] = PERIPHERAL_LIST
  .filter((entry) => (entry.glbPaths ?? []).length > 0)
  .map((entry) => {
    const author = entry.author ?? '';
    const license = entry.license ?? '';
    return { id: entry.id, name: entry.name, category: entry.category, author, license, models: (entry.glbPaths ?? []).length, gap: admitsGap(author) || admitsGap(license) };
  });

/** The keycap models, one row per profile. */
export const KEYCAP_ROWS: PartCreditRow[] = SHIPPED_PART_ROWS.filter((row) => row.category === KEYCAP_CATEGORY);

const PART_ROWS = SHIPPED_PART_ROWS.filter((row) => row.category !== KEYCAP_CATEGORY);

/** The part models that are Lykill's own, summed up: their names and each license line their records give. */
export const OWN_PARTS: { names: string[]; licenses: string[] } = (() => {
  const own = PART_ROWS.filter((row) => isOwnAuthor(row.author));
  return { names: own.map((row) => row.name).sort((a, b) => a.localeCompare(b)), licenses: [...new Set(own.map((row) => row.license || NOT_RECORDED))].sort() };
})();

/** The part models that carry someone else's work, whole or in part, by the catalog's category. */
export const OTHER_PART_GROUPS: Array<{ category: string; rows: PartCreditRow[] }> = (() => {
  const groups = new Map<string, PartCreditRow[]>();
  for (const row of PART_ROWS) {
    if (isOwnAuthor(row.author)) continue;
    groups.set(row.category, [...(groups.get(row.category) ?? []), row]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([category, rows]) => ({ category, rows }));
})();

export interface FontCreditRow {
  folder: string;
  fontFiles: string[];
  /** The copyright lines of the folder's license texts, each once. */
  copyright: string[];
  /** The license each text names itself as, each once (the SIL Open Font License's own line, else the file's name). */
  licenseNames: string[];
  licenses: LicenseText[];
  /** The folder holds no license text. */
  gap: boolean;
}

const OFL_LINE = /SIL Open Font License, Version \d+(\.\d+)*/;

/** The copyright lines a license text opens with: those above the line where the license names itself (the whole
 * text where it never does), so the license's own clauses about a "Copyright Holder" are not taken for one. */
function copyrightLinesOf(text: string): string[] {
  const lines = text.split('\n').map((line) => line.trim());
  const named = lines.findIndex((line) => OFL_LINE.test(line));
  return (named < 0 ? lines : lines.slice(0, named)).filter((line) => /^copyright\b/i.test(line));
}

function fontRowOf(font: FontCredit): FontCreditRow {
  return {
    folder: font.folder,
    fontFiles: font.fontFiles,
    copyright: [...new Set(font.licenses.flatMap((l) => copyrightLinesOf(l.text)))],
    licenseNames: [...new Set(font.licenses.map((l) => OFL_LINE.exec(l.text)?.[0] ?? l.file))],
    licenses: font.licenses,
    gap: font.licenses.length === 0,
  };
}

export const FONT_ROWS: FontCreditRow[] = fontCredits.map(fontRowOf);

/** Lykill's own license file, as the repository's root holds it; `null` where the root holds none. */
export const OWN_LICENSE: LicenseText | null = ownLicense;

/** A text cut at its web addresses, so a row can draw each as a link. An address ends before the punctuation that
 * closes its sentence or bracket. */
export function splitAtLinks(text: string): Array<{ text: string; href: string | null }> {
  const parts: Array<{ text: string; href: string | null }> = [];
  let from = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"'`]+/g)) {
    const url = match[0].replace(/[).,;:]+$/, '');
    if (match.index > from) parts.push({ text: text.slice(from, match.index), href: null });
    parts.push({ text: url, href: url });
    from = match.index + url.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), href: null });
  return parts;
}
