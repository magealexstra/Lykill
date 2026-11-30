/**
 * acceptedCautions.ts -- a caution of the collisions bar the user accepted: what makes a line that caution (its
 * identity), whether a list of acceptances holds a line, THE TWIN RULE (`twinLineOf`: the line on the other half that
 * mirrors a line, any line of the bar; the bar draws the two as one card, `barCards.ts`, and an Accept takes both), and
 * THE ONE PLACE the report takes the acceptances in (`withAcceptedCautions`): an accepted line stays listed, marked
 * `accepted`, is counted in `totalAccepted` alone, lights no key and holds no tone. An error (a line that blocks the
 * export) and a held move are never acceptable.
 *
 * A line is its kind, its half and the bodies it names. A line that measures a figure (a web's thickness, a pair's
 * clearance) is accepted at that figure, and read worse by more than the checks' 0.1 mm (the worse-by itself read to
 * 0.1 mm, as every comparison of a clearance with its minimum is, `clearanceReadsShort`) it is a new caution; a line
 * that measures none is accepted by its words, and any change of them is a new caution. A changed set of bodies (a key
 * renamed or deleted, the line's keys shifting) is a new caution. A pair short in plan (its socket placeholders) is a
 * kind of its own (`PLAN_WEB_KIND`), so the plan gap and the boxes' clearance are never read against each other.
 *
 * Pure: no store. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillAcceptedCaution } from '@/types/lykillBoard';
import {
  isCautionKind, isHeldLine, type CautionFigure, type ClearanceCollisionType, type ClearanceValidationReport, type KeycapCollisionResult, type ThinWebbingWarning,
} from './types';
import { clearanceReadsShort } from './clearanceReading';

/** How much worse than its accepted figure a caution may read and stay accepted, mm: the checks' tolerance. */
const ACCEPTED_WORSE_TOLERANCE_MM = 0.1;

/** The kind an accepted socket throat is stored under: the thin webs are a list of their own, not a collision kind. */
const FRAGILE_WEB_KIND = 'fragile_web';

/** The kind an accepted pair line short in plan is stored under: its figure is the plan gap between the socket
 * placeholders, not the boxes' clearance of a `clearance_deficit`. */
const PLAN_WEB_KIND = 'plan_web';

/** A line of the bar that can be a caution: a key or case line, or a socket throat. */
export type CautionLine = KeycapCollisionResult | ThinWebbingWarning;

const isWebLine = (line: CautionLine): line is ThinWebbingWarning => 'throatThicknessMm' in line;

/** What makes a line the caution it is: its kind, half and bodies, and its figure or else its words. */
export interface CautionIdentity {
  kind: string;
  side: 'left' | 'right';
  keys: string[];
  figure?: CautionFigure;
  message?: string;
}

/** The bodies a line lights: a case line's by name, a pair's two keys. */
export function litBodiesOf(line: CautionLine): string[] {
  if (isWebLine(line)) return [line.keyIdA, line.keyIdB];
  return line.bodyNames ?? [line.keyIdA, line.keyIdB].filter((id) => id !== '');
}

/** The bodies a line names, its part instance with them, each once and sorted. */
function bodiesOf(line: CautionLine): string[] {
  const part = !isWebLine(line) && line.partId ? [line.partId] : [];
  return [...new Set([...litBodiesOf(line), ...part])].sort();
}

/** The caution kinds that report the board's geometry, the only ones a user may accept: a clearance, a lean, the
 * walls, a part's fit or seat. A line that asks for an act or reports a file, a model or an
 * assignment (a save refused, an Assign waiting, a cap with no profile) is no geometry to live with, and takes no
 * Accept. The socket throats (the fragile webs) are geometry too. One line about the parts held is acceptable beside
 * them: a link jack the controller makes needless (`link_not_needed`), which a user may mean to keep. */
const GEOMETRY_CAUTION_KINDS: ReadonlySet<ClearanceCollisionType> = new Set<ClearanceCollisionType>([
  'clearance_deficit', 'key_past_lean', 'walls_issue', 'plate_degraded', 'part_unmounted', 'part_misfit', 'part_proud', 'faceplate_misfit',
  'parts_same_face', 'weight_pocket_omitted', 'link_not_needed',
]);

/** What makes any line of the bar the line it is, a caution or not: its kind, half and bodies, and its figure or else
 * its words. */
function lineIdentityOf(line: CautionLine): CautionIdentity {
  if (isWebLine(line)) {
    return { kind: FRAGILE_WEB_KIND, side: line.side, keys: bodiesOf(line), figure: { mm: line.throatThicknessMm, worseWhen: 'less' } };
  }
  const figure = line.figure;
  const base = { kind: figure?.quantity === 'plan_web' ? PLAN_WEB_KIND : line.collisionType, side: line.side, keys: bodiesOf(line) };
  return figure ? { ...base, figure } : { ...base, message: line.message };
}

/** The identity of a caution's line; null for a line that is no caution (an error, a held move) or no geometry
 * (`GEOMETRY_CAUTION_KINDS`). */
export function cautionIdentityOf(line: CautionLine): CautionIdentity | null {
  if (!isWebLine(line) && (!isCautionKind(line.collisionType) || isHeldLine(line.collisionType) || !GEOMETRY_CAUTION_KINDS.has(line.collisionType))) return null;
  return lineIdentityOf(line);
}

/** The file's record of an acceptance of `identity`: its figure to the thousandth of a mm, else its words. */
export function acceptedEntryOf(identity: CautionIdentity): LykillAcceptedCaution {
  const base = { kind: identity.kind, side: identity.side, keys: [...identity.keys] };
  return identity.figure ? { ...base, figureMm: Math.round(identity.figure.mm * 1000) / 1000 } : { ...base, message: identity.message };
}

function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((k, i) => k === sb[i]);
}

/** Whether `entry` is an acceptance of the caution `identity` is, whatever figure it was accepted at. */
export function isEntryOf(identity: CautionIdentity, entry: LykillAcceptedCaution): boolean {
  if (entry.kind !== identity.kind || entry.side !== identity.side || !sameKeys(entry.keys, identity.keys)) return false;
  return identity.figure ? entry.figureMm !== undefined : entry.message === identity.message;
}

/** How much worse `figure` reads than the figure it was accepted at, mm (negative: better). */
function worseByMm(figure: CautionFigure, acceptedMm: number): number {
  return figure.worseWhen === 'less' ? acceptedMm - figure.mm : figure.mm - acceptedMm;
}

/** Whether `entry` accepts the caution `identity` as it reads now: the same caution, read no worse than the tolerance
 * past its accepted figure, the worse-by read to 0.1 mm like every other clearance against its minimum. */
export function entryAccepts(identity: CautionIdentity, entry: LykillAcceptedCaution): boolean {
  if (!isEntryOf(identity, entry)) return false;
  if (!identity.figure) return true;
  return !clearanceReadsShort(ACCEPTED_WORSE_TOLERANCE_MM, worseByMm(identity.figure, entry.figureMm as number));
}

/** Whether `accepted` holds `line` as it reads now. */
function isLineAccepted(line: CautionLine, accepted: readonly LykillAcceptedCaution[]): boolean {
  const identity = cautionIdentityOf(line);
  return identity !== null && accepted.some((entry) => entryAccepts(identity, entry));
}

/** Two figures closer than this, read to 0.1 mm, are one figure: the checks' tolerance. */
const FIGURES_APART_MM = 0.1;

/** Whether two halves' figures read apart by more than the checks' tolerance (a card then shows both). */
export const figuresReadApart = (a: number, b: number): boolean => clearanceReadsShort(FIGURES_APART_MM, Math.abs(a - b));

/** A key id's side prefix where the words name a key (`L_mi_+2`, `R_mi_+2`). */
export const SIDE_PREFIX = /(?<![A-Za-z0-9_])[LR]_/g;

/** A number in a line's words (a figure, a place's coordinate, a count), its sign with it. */
const NUMBER = /-?\d+(?:\.\d+)?/g;

/** A line's words with its half set aside (`sidelessWordsOf`): the text, its numbers out, and the numbers. */
interface SidelessWords {
  text: string;
  numbers: number[];
}

/** The label a pair's line quotes `body` by, where it carries one (a case line's `labelA` is its keys joined). */
export function quotedLabelOf(line: CautionLine, body: string): string | null {
  if (!isWebLine(line) && line.bodyNames !== undefined) return null;
  if (body === line.keyIdA) return line.labelA;
  return body === line.keyIdB ? line.labelB : null;
}

/** A line's words as its half sees them, so two halves' words compare: the half's words, the line's bodies (by `keys`,
 * in the order the two lines' bodies pair, each with the label a pair's line quotes it by) and every other key's side
 * prefix set aside; its numbers taken out unsigned (a place's coordinate mirrors its sign). */
function sidelessWordsOf(line: CautionLine, keys: readonly string[]): SidelessWords {
  let words = line.message.replace(/\b(?:Left|Right) half\b/g, '<half>').replace(/\b(?:left|right)\b/g, '<side>');
  // A pair's prose quotes its bodies by label (a legend, which the halves may give differently).
  keys.forEach((key, i) => {
    const label = quotedLabelOf(line, key);
    if (label) words = words.split(`'${label}'`).join(`'<body ${i}>'`);
  });
  [...keys].map((key, i) => ({ key, i })).sort((a, b) => b.key.length - a.key.length).forEach(({ key, i }) => {
    words = words.split(key).join(`<body ${i}>`);
  });
  words = words.replace(SIDE_PREFIX, '');
  const numbers = (words.match(NUMBER) ?? []).map((n) => Math.abs(Number(n)));
  return { text: words.replace(NUMBER, '<n>'), numbers };
}

/** Whether two lines' words, set aside as `sidelessWordsOf` does, say the same: the same text, each number reading as
 * its twin's within the checks' tolerance. */
function sameWords(a: SidelessWords, b: SidelessWords): boolean {
  return a.text === b.text && a.numbers.length === b.numbers.length && a.numbers.every((n, i) => !figuresReadApart(n, b.numbers[i]));
}

/**
 * THE TWIN RULE: the line of `among` on the other half that mirrors `line`, any line of the bar (a caution, an error):
 * of the same kind, naming the twins of its bodies (`twinOf`: a key's twin across the mirror, a body with none standing
 * for itself), both measuring a figure (which may read apart: the card shows both) or both naming none, and for a line
 * with no figure the same words with the half, the bodies, their labels and every key's side set aside and each number
 * in them reading as its twin's (`sameWords`): words that read a figure apart are two lines, since one card's words
 * cannot carry both. Null where there is none.
 */
export function twinLineOf<T extends CautionLine>(line: T, among: readonly T[], twinOf: (body: string) => string): T | null {
  const identity = lineIdentityOf(line);
  const twinKeys = identity.keys.map(twinOf);
  const wanted = [...twinKeys].sort();
  for (const other of among) {
    if (other.side === identity.side || isWebLine(other) !== isWebLine(line)) continue;
    const theirs = lineIdentityOf(other);
    if (theirs.kind !== identity.kind || !sameKeys(theirs.keys, wanted)) continue;
    if (identity.figure === undefined && theirs.figure === undefined
      && !sameWords(sidelessWordsOf(line, identity.keys), sidelessWordsOf(other, twinKeys))) continue;
    if ((identity.figure === undefined) !== (theirs.figure === undefined)) continue;
    return other;
  }
  return null;
}

/**
 * THE REPORT WITH THE ACCEPTANCES TAKEN IN: each caution line `accepted` holds as it reads now is marked `accepted`,
 * leaves `totalDeficits` (a key or case line) or `totalWarnings` (a socket throat) for `totalAccepted`, and lights no
 * key that no standing line also names. `isValid` is read again from what stands. A report with nothing accepted is
 * handed back as it is.
 */
export function withAcceptedCautions(report: ClearanceValidationReport, accepted: readonly LykillAcceptedCaution[]): ClearanceValidationReport {
  if (accepted.length === 0) return report;
  const collisions = report.collisions.map((c) => (isLineAccepted(c, accepted) ? { ...c, accepted: true as const } : c));
  const thinWebs = report.thinWebs.map((w) => (isLineAccepted(w, accepted) ? { ...w, accepted: true as const } : w));
  const acceptedLines = collisions.filter((c) => c.accepted).length;
  const acceptedWebs = thinWebs.filter((w) => w.accepted).length;
  if (acceptedLines + acceptedWebs === 0) return report;
  // A key stays lit while a line that stands names it; one only accepted lines name goes dark.
  const unlit = (lines: readonly CautionLine[], lit: ReadonlySet<string>): Set<string> => {
    const standing = new Set(lines.filter((l) => !l.accepted).flatMap(litBodiesOf));
    const dark = new Set(lines.filter((l) => l.accepted).flatMap(litBodiesOf).filter((id) => !standing.has(id)));
    return new Set([...lit].filter((id) => !dark.has(id)));
  };
  const totalDeficits = report.totalDeficits - acceptedLines;
  const totalWarnings = report.totalWarnings - acceptedWebs;
  const totalAccepted = acceptedLines + acceptedWebs;
  return {
    ...report,
    collisions,
    thinWebs,
    deficitKeyIds: unlit(collisions.filter((c) => isCautionKind(c.collisionType)), report.deficitKeyIds),
    thinWebKeyIds: unlit(thinWebs, report.thinWebKeyIds),
    totalDeficits,
    totalWarnings,
    totalAccepted,
    isValid: report.totalErrors === 0 && totalDeficits === 0 && totalWarnings === 0,
    summary: `${report.totalErrors} collision(s) and ${totalDeficits + totalWarnings} caution(s) standing, ${totalAccepted} accepted.`,
  };
}
