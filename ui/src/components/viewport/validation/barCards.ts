/**
 * barCards.ts -- the bar's lines as its cards, ONE CARD A FAULT: a line whose twin stands on the other half (the twin
 * rule, `twinLineOf`) is one card marked both halves, its bodies named once without the side, one figure (both where
 * they read apart by more than the checks' 0.1 mm), its Accept taking both halves. A blocking line and its twin are one
 * card too; the export still reads each half's lines (`exportRule.ts`), never the cards. A line on one half only is a
 * card of its own. A pair in two caution states (one half accepted, its twin read worse than its acceptance and
 * standing) is two cards, each its own half's, each carrying the other as its `twin`: the standing one counts amber, the
 * accepted one yellow, and an Accept or Un-accept of either takes both. The bar's figures count the cards
 * (`barCardCounts`).
 *
 * Pure: no store. Strictly zero emojis. 100% strict TypeScript.
 */

import { isCaseCollision, isCautionKind, type BarCards, type BarLineCard, type ClearanceValidationReport, type KeycapCollisionResult, type ThinWebbingWarning } from './types';
import { figuresReadApart, litBodiesOf, quotedLabelOf, SIDE_PREFIX, twinLineOf, type CautionLine } from './acceptedCautions';

const isWebLine = (line: CautionLine): line is ThinWebbingWarning => 'throatThicknessMm' in line;

/** The cards of one list of lines, in the lines' order: each line paired with its twin among the lines not yet on a
 * card, the left first; a pair in two caution states two cards. */
function cardsOf<T extends KeycapCollisionResult | ThinWebbingWarning>(lines: readonly T[], twinOf: ((body: string) => string) | null): BarLineCard<T>[] {
  const taken = new Set<T>();
  const cards: BarLineCard<T>[] = [];
  for (const line of lines) {
    if (taken.has(line)) continue;
    taken.add(line);
    const twin = twinOf ? twinLineOf(line, lines.filter((l) => !taken.has(l)), twinOf) : null;
    if (!twin) {
      cards.push({ lines: [line] });
      continue;
    }
    taken.add(twin);
    // The half read off a copy, so the test narrows no line out of `T`.
    const side: 'left' | 'right' = line.side;
    const [left, right]: [T, T] = side === 'left' ? [line, twin] : [twin, line];
    if ((left.accepted === true) === (right.accepted === true)) cards.push({ lines: [left, right] });
    else cards.push({ lines: [left], twin: right }, { lines: [right], twin: left });
  }
  return cards;
}

/** The report's lines as the bar's cards; `twinOf` the twin of a body across the mirror (a body with none, itself), or
 * null where the report is no board's halves: each line its own card. */
export function barCardsOf(report: Pick<ClearanceValidationReport, 'collisions' | 'thinWebs'>, twinOf: ((body: string) => string) | null): BarCards {
  return { collisions: cardsOf(report.collisions, twinOf), thinWebs: cardsOf(report.thinWebs, twinOf) };
}

/** The report with its cards (`ClearanceValidationReport.cards`). */
export function withBarCards(report: ClearanceValidationReport, twinOf: (body: string) => string): ClearanceValidationReport {
  return { ...report, cards: barCardsOf(report, twinOf) };
}

/** The report's cards: its own, else each line its own card. */
export const cardsOfReport = (report: ClearanceValidationReport): BarCards => report.cards ?? barCardsOf(report, null);

/** Whether the card is accepted (its lines share one caution state). */
export const cardAccepted = (card: BarLineCard<CautionLine>): boolean => card.lines[0].accepted === true;

/** The bar's figures, a card each: the blocking cards, the standing caution cards (key and case lines), the standing
 * socket throats, and the accepted cards. */
export function barCardCounts(cards: BarCards): { errors: number; cautions: number; webs: number; accepted: number } {
  const caution = (card: BarLineCard<KeycapCollisionResult>): boolean => isCautionKind(card.lines[0].collisionType);
  return {
    errors: cards.collisions.filter((c) => !caution(c)).length,
    cautions: cards.collisions.filter((c) => caution(c) && !cardAccepted(c)).length,
    webs: cards.thinWebs.filter((c) => !cardAccepted(c)).length,
    accepted: [...cards.collisions, ...cards.thinWebs].filter(cardAccepted).length,
  };
}

/** Every line an Accept or Un-accept of the card takes: its own and the twin it carries. */
export const cardActLines = <T extends CautionLine>(card: BarLineCard<T>): T[] => [...card.lines, ...(card.twin ? [card.twin] : [])];

/** The halves the card stands on. */
export const cardSidesOf = (card: BarLineCard<CautionLine>): ('left' | 'right')[] => card.lines.map((l) => l.side);

/** A body's name without its half (`L_mi_+2` is `mi_+2`). */
const sideless = (id: string): string => id.replace(/^[LR]_/, '');

/** The bodies the card names, each once: a one-half card's as they are; a two-half card's without the side where the
 * two halves name the same bodies so, else both halves' as they are. */
export function cardNamesOf(card: BarLineCard<CautionLine>): string[] {
  const first = litBodiesOf(card.lines[0]);
  if (card.lines.length < 2) return first;
  const second = litBodiesOf(card.lines[1]);
  const once = [...new Set(first.map(sideless))];
  const theirs = new Set(second.map(sideless));
  return once.length === theirs.size && once.every((n) => theirs.has(n)) ? once : [...first, ...second];
}

/** Whether a two-half card names its bodies without the side (`cardNamesOf`). */
export function cardNamesSideless(card: BarLineCard<CautionLine>): boolean {
  return card.lines.length === 2 && cardNamesOf(card).length < litBodiesOf(card.lines[0]).length + litBodiesOf(card.lines[1]).length;
}

/** The card's words: a one-half card's line's; a two-half card's the left line's, said of both halves (the twin rule
 * read the two halves' words as the same with the side set aside): a body the halves label apart (a legend, `'B'` on
 * the left and `'N'` on the right) named by both labels, the card's bodies named without the side where `cardNamesOf`
 * names them so, and every other key the words name without its side. */
export function cardMessageOf(card: BarLineCard<CautionLine>): string {
  const line = card.lines[0];
  if (card.lines.length < 2) return line.message;
  const twin = card.lines[1];
  let words = line.message
    .replace(/\b(?:Left|Right) half\b/g, 'Both halves')
    .replace(/\bThe (?:left|right) half's\b/g, "Each half's")
    .replace(/\bthe (?:left|right) half's\b/g, "each half's");
  const bodies = litBodiesOf(line);
  for (const id of bodies) {
    const label = quotedLabelOf(line, id);
    const twinId = litBodiesOf(twin).find((other) => sideless(other) === sideless(id));
    const twinLabel = twinId === undefined ? null : quotedLabelOf(twin, twinId);
    if (label && twinLabel && sideless(twinLabel) !== sideless(label)) words = words.split(`'${label}'`).join(`'${label}' / '${twinLabel}'`);
  }
  // The card's own bodies keep their side unless `cardNamesSideless`; held as placeholders while every other key's
  // side comes off.
  const held = cardNamesSideless(card) ? [] : [...bodies].sort((a, b) => b.length - a.length);
  held.forEach((id, i) => { words = words.split(id).join(`\u0000${i}\u0000`); });
  words = words.replace(SIDE_PREFIX, '');
  held.forEach((id, i) => { words = words.split(`\u0000${i}\u0000`).join(id); });
  return words;
}

/** The figure a line reads, mm: a socket throat's thickness, a caution's figure, a pair's clearance (a penetration
 * negative), a case line's depth (negative); null for a case line that measures nothing. */
export function lineFigureMm(line: CautionLine): number | null {
  if (isWebLine(line)) return line.throatThicknessMm;
  if (line.figure) return line.figure.mm;
  if (line.penetrationDepthMm > 0) return -line.penetrationDepthMm;
  return isCaseCollision(line.collisionType) ? null : line.clearanceMm;
}

/** A two-half card's two figures, left first, where they read apart by more than the checks' tolerance; null where
 * the card shows one figure. */
export function cardFiguresApart(card: BarLineCard<CautionLine>): [number, number] | null {
  if (card.lines.length < 2) return null;
  const a = lineFigureMm(card.lines[0]);
  const b = lineFigureMm(card.lines[1]);
  if (a === null || b === null) return null;
  return figuresReadApart(a, b) ? [a, b] : null;
}
