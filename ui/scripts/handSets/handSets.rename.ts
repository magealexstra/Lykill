/**
 * handSets.rename -- THE RENAME of one board file into the hand sets' shape (`lykillBoard.handSets.ts`): the file's
 * single set, everything it posed once for every hand, goes under the hand it was saved under, and the default flag
 * names it; a file with no set takes its old `poseDefaults.handSize` as its flag. Pure JSON over the file as read; the
 * hand's content it needs comes in `RenameContext`.
 *
 * - THE SET'S HAND: a ruled hand where the board has one (`RULED_SET_HANDS`: the tuning's hand, the size preset's
 *   stamp, its moves unstamped), else `poseDefaults.skra` where the file names one, else the stamp hand's size preset
 *   (`poseDefaults.stampHand.handSizePreset`, never `custom`), else `poseDefaults.handSize`. A file whose hand is none
 *   of these stops the pass, named.
 * - THE SET: the welled block's moves (`adjustments` holding a move, `thumb`), its neither places, its heights
 *   (`boardHeight`, `height`), each part's welled seat (`parts[].seat.welled`, by part id), and a top-level
 *   `handPoseMoves`. A file never saved welled and with no Hand Pose move gets no set.
 * - THE SET'S STAMP: from the stamp hand where the file has one (`stampOfStampHand`), else the size preset's content
 *   (`RenameContext.presetStamp`): a file with caches and no stamp hand converts under its default size.
 * - What stays: the welled block's `seats` and `thumbShape`, a part's flat seat, every other field, in its order.
 * - What goes: `poseDefaults.handSize`, `skra`, `stampHand`; the welled block's moved fields; `parts[].seat.welled`;
 *   the top-level `handPoseMoves`. The default flag (`poseDefaults.handSet`) takes `handSize`'s place.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHandStamp } from '@/types/lykillBoard.stamp';
import { HAND_STAMP_FIELDS } from '@/types/lykillBoard.stamp';
import { HAND_SET_FIELDS, type HandSizeSetId, isHandSizeSetId } from '@/types/lykillBoard.handSets';
import { SKRA_FACT_KEYS, type LykillSkra } from '@/types/lykillSkra';

type Json = Record<string, unknown>;

/** What the rename reads beyond the file: the profiles and the presets' stamps. */
export interface RenameContext {
  /** The profile `id` (an `assets/skra` file), or undefined where none is on this machine. */
  skra: (id: string) => LykillSkra | undefined;
  /** The size a profile reads as (the preset nearest its hand length). */
  sizeOfSkra: (skra: LykillSkra) => HandSizeSetId;
  /** The stamp of a fresh app's hand at the size preset `size`, with the board's gaps (`gaps`) laid on. */
  presetStamp: (size: HandSizeSetId, gaps: { rowGapMm?: number; columnGapMm?: number }) => LykillHandStamp;
  /** The gap the store holds where neither the board nor the profile sets one. */
  defaultGapMm: { rowGapMm: number; columnGapMm: number };
  /** The scales the pose reads while the Disparity switch is off. */
  neutralDisparity: { heightDisparityScale: number; staggerDisparityScale: number };
}

/** One board's rename: the file as converted (or the file itself when nothing changes), and what was decided. */
export interface RenameResult {
  board: Json;
  /** The set id the file's set went under, or null (no set). */
  setId: string | null;
  /** Where the set's stamp came from. */
  stampFrom: 'stampHand' | 'preset' | null;
  /** Notes for the run's log: values neither the stamp hand nor the profile had, and what stood in. */
  notes: string[];
  /** True where the set's moves carry no stamp by ruling (`RULED_SET_HANDS`). */
  unstamped: boolean;
}

const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** `obj` with its fields in `order` first (an absent one left out), every other field after in its own order. */
function ordered(obj: Json, order: readonly string[]): Json {
  const out: Json = {};
  for (const k of order) if (obj[k] !== undefined) out[k] = obj[k];
  for (const [k, v] of Object.entries(obj)) if (!(k in out)) out[k] = v;
  return out;
}

/** `obj` rebuilt in its own order with the entries of `insert` standing where `key` stood (`insert` empty: `key` left out). */
function replaceKey(obj: Json, key: string, insert: Json): Json {
  const out: Json = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === key) Object.assign(out, insert);
    else out[k] = v;
  }
  if (!(key in obj)) Object.assign(out, insert);
  return out;
}

/** The hand the file's set was saved under, or throws naming the file. */
function setIdOf(boardId: string, pose: Json): string {
  if (typeof pose.skra === 'string') return pose.skra;
  const hand = isRecord(pose.stampHand) ? pose.stampHand.handSizePreset : undefined;
  if (typeof hand === 'string' && hand !== 'custom') return hand;
  if (typeof hand === 'string') throw new Error(`${boardId}: the stamp hand is a custom hand and the file names no profile (poseDefaults.skra): its set has no hand to go under`);
  if (typeof pose.handSize === 'string') return pose.handSize;
  throw new Error(`${boardId}: the file has a set to convert and names no hand (no poseDefaults.skra, stampHand or handSize)`);
}

/** A profile's facts as a stamp holds them: the value of each fact entered, by `SKRA_FACT_KEYS`. */
function factsOf(skra: LykillSkra): Partial<Record<string, number>> {
  const out: Partial<Record<string, number>> = {};
  for (const key of SKRA_FACT_KEYS) {
    const fact = skra.facts[key];
    if (fact) out[key] = fact.value;
  }
  return out;
}

/**
 * The set's stamp from the file's stamp hand (`LykillStampHand` of the old shape), with what it lacks from the
 * profile the set is keyed by (`skra`):
 * - `facts`: the profile's facts.
 * - `size`: a size hand's own; a profile's, the preset nearest its hand length (`sizeOfSkra`).
 * - the gaps: the board's (`poseDefaults.rowGapMm`, `columnGapMm`), else the profile's preference, else the store's.
 * - the scales and the offsets as the pose read them: the Disparity switch off reads the neutral scales, the Offsets
 *   switch off reads no offset; neither switch is in the stamp.
 */
function stampOfStampHand(boardId: string, hand: Json, pose: Json, skra: LykillSkra, ctx: RenameContext, notes: string[]): LykillHandStamp {
  const facts = factsOf(skra);
  const gap = (field: 'rowGapMm' | 'columnGapMm'): number => {
    if (typeof pose[field] === 'number') return pose[field] as number;
    const pref = skra.preferences[field];
    if (pref !== null) return pref;
    notes.push(`${boardId}: ${field} is set by neither the board nor the profile; the stamp takes the store's ${ctx.defaultGapMm[field]}`);
    return ctx.defaultGapMm[field];
  };
  const preset = hand.handSizePreset as LykillHandStamp['handSizePreset'];
  const disparityOn = hand.disparityOn === true;
  const offsetsOn = hand.offsetsEnabled === true;
  const stamp: LykillHandStamp = {
    handSizePreset: preset,
    size: preset === 'custom' ? ctx.sizeOfSkra(skra) : preset,
    facts,
    biometrics: copy(hand.biometrics) as LykillHandStamp['biometrics'],
    ...(hand.restingTipOverrides !== undefined ? { restingTipOverrides: copy(hand.restingTipOverrides) as LykillHandStamp['restingTipOverrides'] } : {}),
    rowGapMm: gap('rowGapMm'),
    columnGapMm: gap('columnGapMm'),
    heightDisparityScale: disparityOn ? hand.heightDisparityScale as number : ctx.neutralDisparity.heightDisparityScale,
    staggerDisparityScale: disparityOn ? hand.staggerDisparityScale as number : ctx.neutralDisparity.staggerDisparityScale,
    fingerArcOffsetDeg: offsetsOn ? copy(hand.fingerArcOffsetDeg) as LykillHandStamp['fingerArcOffsetDeg'] : { pointer: { near: 0, far: 0 }, middle: { near: 0, far: 0 }, ring: { near: 0, far: 0 }, pinky: { near: 0, far: 0 } },
    fingerSplayDeg: offsetsOn ? copy(hand.fingerSplayDeg) as LykillHandStamp['fingerSplayDeg'] : { pointer: 0, middle: 0, ring: 0, pinky: 0 },
    extendedSplayDeg: offsetsOn ? copy(hand.extendedSplayDeg) as LykillHandStamp['extendedSplayDeg'] : {},
    tipOffsets: offsetsOn ? copy(hand.tipOffsets) as LykillHandStamp['tipOffsets'] : {
      digits: Object.fromEntries(['pointer', 'middle', 'ring', 'pinky', 'thumb'].map((d) => [d, { spreadMm: 0, setbackMm: 0, heightMm: 0 }])) as LykillHandStamp['tipOffsets']['digits'],
      extended: {},
    },
  };
  return ordered(stamp as unknown as Json, HAND_STAMP_FIELDS) as unknown as LykillHandStamp;
}

/** True when an adjustments block holds a move (`keyOverrides` with an entry). */
const holdsMove = (a: unknown): boolean => isRecord(a) && isRecord(a.keyOverrides) && Object.keys(a.keyOverrides).length > 0;

/**
 * The boards whose set goes under another hand than the file names: the hand the tuning was made under, where the file
 * names the hand of the session that saved it. The set takes that size's preset stamp (`unstampMoves`).
 */
const RULED_SET_HANDS: Readonly<Record<string, HandSizeSetId>> = { glofi: 'large' };

/** `set`'s moves (finger, thumb, Hand Pose) copied with their stamps left out: read over the set's hand's defaults. */
export function unstampMoves(set: Json): void {
  for (const f of ['adjustments', 'thumb', 'handPoseMoves']) if (set[f] !== undefined) set[f] = copy(set[f]);
  const strip = (moves: unknown): void => {
    if (!isRecord(moves)) return;
    for (const move of Object.values(moves)) if (isRecord(move)) delete move.stamp;
  };
  if (isRecord(set.adjustments)) strip(set.adjustments.keyOverrides);
  if (isRecord(set.thumb)) { strip(set.thumb.switches); strip(set.thumb.clusterBySide); }
  strip(set.handPoseMoves);
}

/** The welled block's fields that move into the set (all but `seats` and `thumbShape`). */
const MOVED_WELLED_FIELDS = ['adjustments', 'thumb', 'neitherPlaces', 'boardHeight', 'height'] as const;

/** THE RENAME of `file` (see the file's head). Throws naming the board where a rule cannot be kept. */
export function renameBoard(file: Json, ctx: RenameContext): RenameResult {
  const boardId = String(file.id);
  const notes: string[] = [];
  const pose: Json = isRecord(file.poseDefaults) ? file.poseDefaults : {};
  const welled = isRecord(file.welled) ? file.welled : undefined;
  const parts = Array.isArray(file.parts) ? file.parts as Json[] : [];
  const handPoseMoves = isRecord(file.handPoseMoves) ? file.handPoseMoves : undefined;
  // A file already in the new shape is left as it is: the pass runs once, and again changes nothing.
  if ('handSets' in file || 'handSet' in pose) return { board: file, setId: null, stampFrom: null, notes, unstamped: false };

  // The set, gathered in the set's field order.
  const set: Json = {};
  if (welled) {
    if (holdsMove(welled.adjustments)) set.adjustments = welled.adjustments;
    for (const f of ['thumb', 'neitherPlaces'] as const) if (welled[f] !== undefined) set[f] = welled[f];
  }
  const partSeats: Json = {};
  for (const part of parts) {
    const seat = isRecord(part.seat) ? part.seat : undefined;
    if (seat?.welled !== undefined) partSeats[String(part.id)] = seat.welled;
  }
  if (Object.keys(partSeats).length > 0) {
    if (!welled) throw new Error(`${boardId}: a part carries a welled seat on a board with no welled block`);
    set.partSeats = partSeats;
  }
  if (handPoseMoves && Object.keys(handPoseMoves).length > 0) set.handPoseMoves = handPoseMoves;
  if (welled) for (const f of ['boardHeight', 'height'] as const) if (welled[f] !== undefined) set[f] = welled[f];
  const hasSet = welled !== undefined || set.handPoseMoves !== undefined;

  let setId: string | null = null;
  let stampFrom: RenameResult['stampFrom'] = null;
  const nextPose: Json = { ...pose };
  delete nextPose.skra;
  delete nextPose.stampHand;
  const ruled = RULED_SET_HANDS[boardId];
  if (hasSet) {
    setId = ruled ?? setIdOf(boardId, pose);
    const hand = isRecord(pose.stampHand) && !ruled ? pose.stampHand : undefined;
    let stamp: LykillHandStamp;
    if (ruled) {
      // The tuning's hand, not the session's: the set takes the size's own stamp, and its moves, measured from the
      // session's defaults, carry no stamp, so they read as the tuning's numbers over this hand's defaults.
      stamp = ctx.presetStamp(ruled, { rowGapMm: pose.rowGapMm as number | undefined, columnGapMm: pose.columnGapMm as number | undefined });
      stampFrom = 'preset';
      unstampMoves(set);
      notes.push(`${boardId}: keyed ${ruled}, the hand its numbers were made under, with the ${ruled} preset's stamp; its moves' stamps (the saving session's hand) left out`);
    } else if (hand) {
      const skra = ctx.skra(setId);
      if (!skra) throw new Error(`${boardId}: the set's hand ${setId} is no profile on this machine: its facts cannot be read`);
      stamp = stampOfStampHand(boardId, hand, pose, skra, ctx, notes);
      stampFrom = 'stampHand';
    } else {
      if (!isHandSizeSetId(setId)) throw new Error(`${boardId}: the set has no stamp hand and its hand ${setId} is no size preset`);
      stamp = ctx.presetStamp(setId, { rowGapMm: pose.rowGapMm as number | undefined, columnGapMm: pose.columnGapMm as number | undefined });
      stampFrom = 'preset';
      notes.push(`${boardId}: no stamp hand; the set takes the ${setId} preset's content as its stamp`);
    }
    set.stamp = stamp;
  }
  // The default flag takes `handSize`'s place on every board: the set's hand, else the size the file opened on.
  const flagHand = setId ?? (typeof pose.handSize === 'string' ? pose.handSize : undefined);
  if (flagHand === undefined) throw new Error(`${boardId}: the file names no hand to open under (no set, no poseDefaults.handSize)`);
  const flag: Json = { handSet: flagHand };
  const poseOut = 'handSize' in pose ? replaceKey(nextPose, 'handSize', flag) : { ...flag, ...nextPose };

  // The board, field by field in its order.
  let out: Json = {};
  for (const [k, v] of Object.entries(file)) {
    if (k === 'handPoseMoves') continue;
    if (k === 'poseDefaults') { if (Object.keys(poseOut).length > 0) out.poseDefaults = poseOut; continue; }
    if (k === 'welled' && welled) {
      const kept: Json = {};
      for (const [wk, wv] of Object.entries(welled)) if (!(MOVED_WELLED_FIELDS as readonly string[]).includes(wk)) kept[wk] = wv;
      out.welled = kept;
      out.handSets = { [setId as string]: ordered(set, HAND_SET_FIELDS) };
      continue;
    }
    if (k === 'parts') {
      out.parts = parts.map((part) => {
        const seat = isRecord(part.seat) ? part.seat : undefined;
        if (!seat || seat.welled === undefined) return part;
        const rest: Json = { ...seat };
        delete rest.welled;
        return Object.keys(rest).length > 0 ? { ...part, seat: rest } : Object.fromEntries(Object.entries(part).filter(([pk]) => pk !== 'seat'));
      });
      continue;
    }
    out[k] = v;
  }
  if (setId !== null && !welled) {
    // A flat set alone (no welled block): it stands where `handPoseMoves` stood.
    const at: Json = {};
    for (const k of Object.keys(file)) {
      if (k === 'handPoseMoves') at.handSets = { [setId]: ordered(set, HAND_SET_FIELDS) };
      else if (k in out) at[k] = out[k];
    }
    out = at;
  }
  return { board: out, setId, stampFrom, notes, unstamped: ruled !== undefined && hasSet };
}
