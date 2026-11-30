/**
 * The badge generator: the one function from a board file, a craft file or a board index listing, and the state the
 * board is shown in, to the badges that describe it. A window asks for the badges it wants by name and draws what it
 * gets; it reads no file and types no fact of its own. What depends on how the board is shown (its shape, the switch
 * and keycap in use, the keys counted) is read from the state handed in; everything else is read from the file.
 *
 * Each badge names the owner of its fact: a stage (its token is `STAGE_TONE`), `type` (the system cobalt) or `none`
 * (a fact no stage owns, the neutral wool). The generator holds no colour; `Badge.tsx` reads the owner's tone.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { type BoardListing, isProjectBoard, listBoards, readBoardFilesVersion } from '@/data/boardLoader';
import { SWITCH_TYPE_LABEL, boardSwitchTypes, defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import { keymapLayoutName } from '@/data/layouts';
import type { KeycapProfile, SwitchType } from '@/types/keyboardTypes.catalogEnums';
import { type LykillBoard, type LykillKeymap, fileSetsPose } from '@/types/lykillBoard';
import type { LykillSmid } from '@/types/lykillSmid';
import { keyCountsOf } from '@/stores/keyboardStore/keyboardStore.keyCounts';
import { totalKeysOf } from '@/data/boardKeyCounts';
import type { StageName } from './toneSteps';
import type { LykillSide } from '@/types/lykillBoard.side';

/** Every badge the generator can give, by the name a window asks for it with. */
export type BadgeName =
  | 'name' | 'type' | 'category' | 'shape' | 'keys' | 'thumbs' | 'layout'
  | 'switch' | 'keycap' | 'dimensions' | 'pose' | 'project' | 'author';

/** Who owns a badge's fact: a stage, `type` (hand-wired, PCB, Panel, Box: the system cobalt) or `none` (no stage owns it). */
export type BadgeOwner = StageName | 'type' | 'none';

export interface BoardBadge {
  name: BadgeName;
  /** The text the badge shows. */
  text: string;
  /** The fact in a form a filter or a search compares: the switch type, the lowercase category, the count. */
  value: string;
  owner: BadgeOwner;
}

/** How the board is shown; every field is absent where nothing is shown, and its badge is then absent too. */
export interface BadgeShown {
  shape?: 'flat' | 'welled';
  /** The switch standard in use; absent, the badge lists every standard the file names. */
  switchType?: SwitchType;
  /** The keycap profile in use; absent, the file's, else the default of the switch standard. */
  keycapProfile?: KeycapProfile;
  /** The keys the viewport counts (off-PCB additions in, deleted keys out); absent, the store's count over the file alone. */
  keyCount?: number;
  /** The thumb keys the viewport counts, by body; absent, the store's count over the file alone. */
  thumbCounts?: Partial<Record<LykillSide, number>>;
  /** The keymap the board shows (the session's edit over the file's); absent, the file's. */
  keymap?: LykillKeymap;
}

export type BadgeSubject = LykillBoard | LykillSmid | BoardListing;

let boardListings: ReadonlyMap<string, BoardListing> | null = null;
/** The board files' version the listings were read at (a loaded project's boards change the list). */
let boardListingsVersion = -1;

/** The board index's listing of a board id; `undefined` for anything not a listed board. */
export function boardListingOf(id: string): BoardListing | undefined {
  if (boardListings === null || boardListingsVersion !== readBoardFilesVersion()) {
    boardListingsVersion = readBoardFilesVersion();
    boardListings = new Map(listBoards().map((b) => [b.id, b]));
  }
  return boardListings.get(id);
}

/** The category each asset-tree directory reads as. */
const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  split: 'Split',
  unibody: 'Unibody',
  gamepad: 'Gamepad',
  macropad: 'Macro',
  plate: 'Plate',
};

function categoryOfListing(listing: BoardListing): string {
  if (CATEGORY_LABELS[listing.category] === undefined) {
    throw new Error(`Board "${listing.id}" is in the unknown category "${listing.category}".`);
  }
  return listing.category;
}

/** The category of a board file the index does not list: read off its id, name and topology. */
function categoryOfFile(board: LykillBoard): string {
  const text = `${board.id} ${board.name}`.toLowerCase();
  if (text.includes('gamepad')) return 'gamepad';
  if (text.includes('macropad') || text.includes('numpad')) return 'macropad';
  return board.topology.isSplit === false ? 'unibody' : 'split';
}

const badge = (name: BadgeName, text: string, owner: BadgeOwner, value: string = text): BoardBadge => ({ name, text, value, owner });

function categoryBadge(category: string): BoardBadge {
  return badge('category', CATEGORY_LABELS[category] ?? category, 'matrix', category);
}

const keysBadge = (keyCount: number): BoardBadge => badge('keys', `${keyCount} keys`, 'matrix', String(keyCount));

function thumbsBadge(counts: Partial<Record<LykillSide, number>>): BoardBadge | null {
  const left = counts.left ?? 0;
  const right = counts.right ?? 0;
  const center = counts.center ?? 0;
  if (left + right + center === 0) return null;
  const total = left + right + center;
  return badge('thumbs', left > 0 || right > 0 ? `${left} + ${right} thumbs` : `${center} thumbs`, 'matrix', String(total));
}

function craftBadges(craft: LykillSmid): BoardBadge[] {
  const badges = [badge('name', craft.name, 'craft'), badge('type', craft.kind === 'box' ? 'Box' : 'Panel', 'type', craft.kind)];
  if (craft.kind === 'box') {
    const { lengthMm, widthMm, heightMm } = craft.size;
    badges.push(badge('dimensions', `${lengthMm} x ${widthMm} x ${heightMm} mm`, 'walls'));
  }
  return badges;
}

function listingBadges(listing: BoardListing): BoardBadge[] {
  const badges = [
    badge('name', listing.name, 'matrix'),
    badge('type', listing.tier === 'pcbs' ? 'PCB' : 'Hand-wired', 'type', listing.tier === 'pcbs' ? 'pcb' : 'hand-wired'),
    categoryBadge(categoryOfListing(listing)),
    keysBadge(totalKeysOf(listing.keyCounts)),
  ];
  const thumbs = thumbsBadge(listing.keyCounts.thumbs);
  if (thumbs) badges.push(thumbs);
  if (isProjectBoard(listing.id)) badges.push(badge('project', 'Project', 'none'));
  return badges;
}

function boardBadges(board: LykillBoard, shown: BadgeShown): BoardBadge[] {
  const isPcb = board.assets.njosnPath !== undefined;
  const listing = boardListingOf(board.id);
  const badges: BoardBadge[] = [
    badge('name', board.name, 'matrix'),
    badge('type', isPcb ? 'PCB' : 'Hand-wired', 'type', isPcb ? 'pcb' : 'hand-wired'),
    categoryBadge(listing ? categoryOfListing(listing) : categoryOfFile(board)),
  ];
  if (shown.shape !== undefined) badges.push(badge('shape', shown.shape === 'welled' ? 'Welled' : 'Flat', 'matrix', shown.shape));
  const fileCounts = shown.keyCount === undefined || shown.thumbCounts === undefined ? keyCountsOf(board) : null;
  const keyCount = shown.keyCount ?? (fileCounts ? totalKeysOf(fileCounts) : 0);
  badges.push(keysBadge(keyCount));
  const thumbs = thumbsBadge(shown.thumbCounts ?? fileCounts?.thumbs ?? {});
  if (thumbs) badges.push(thumbs);
  const layout = keymapLayoutName(shown.keymap ?? board.keymap);
  if (layout) badges.push(badge('layout', layout, 'edit'));
  const standards = shown.switchType ? [shown.switchType] : boardSwitchTypes(board);
  for (const type of standards) badges.push(badge('switch', SWITCH_TYPE_LABEL[type], 'matrix', type));
  const profile = shown.keycapProfile ?? board.keycapProfile ?? (standards[0] ? defaultKeycapProfileOf(standards[0]) : undefined);
  if (profile) badges.push(badge('keycap', `${profile} keycaps`, 'matrix', profile));
  if (fileSetsPose(board)) badges.push(badge('pose', 'File pose', 'hand'));
  if (isProjectBoard(board.id)) badges.push(badge('project', 'Project', 'none'));
  if (board.catalog?.author) badges.push(badge('author', board.catalog.author, 'none'));
  return badges;
}

/**
 * The badges of a board file, a craft file or a board index listing, in the order a window draws them: the name, the
 * type, the category, the shape, the key and thumb counts, the layout, the switch standards, the keycap profile, the
 * dimensions, then the provenance (pose, project, author). A fact the subject does not have gives no badge.
 */
export function generateBadges(subject: BadgeSubject, shown: BadgeShown = {}): BoardBadge[] {
  if ('panels' in subject) return craftBadges(subject);
  if ('tier' in subject) return listingBadges(subject);
  return boardBadges(subject, shown);
}

/** The badges of a thumb cluster entry: its name, whether it is flat, and the keys of the hand shown. */
export function clusterBadges(cluster: { name: string; keyCount: number; isFlat: boolean }): BoardBadge[] {
  return [
    badge('name', cluster.name, 'matrix'),
    badge('shape', cluster.isFlat ? 'Flat' : 'Curved', 'matrix', cluster.isFlat ? 'flat' : 'curved'),
    keysBadge(cluster.keyCount),
  ];
}

/** The badges of a generated list that carry this name, in order (a board listing two switch standards has two). */
export function badgesNamed(badges: readonly BoardBadge[], ...names: BadgeName[]): BoardBadge[] {
  return badges.filter((b) => names.includes(b.name));
}

/** A board id's asset-tree category (split, unibody, gamepad, macropad); `undefined` for anything not a board. */
export function boardCategoryOf(id: string): string | undefined {
  return boardListingOf(id)?.category;
}
