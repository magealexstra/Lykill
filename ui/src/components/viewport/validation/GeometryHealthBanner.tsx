/**
 * Real-Time Geometry Health & Clearance HUD Banner.
 *
 * Displays live CAD clearance telemetry, keycap pair collisions and clearance deficits (keep-out boxes tested at rest
 * with the cap swept through travel, under the 0.5mm buffer), fragile webbing throats (under the 1.2mm web minimum),
 * exact millimeter measurement readouts, and actionable parametric slider recommendations. THREE TIERS, by the export
 * rule alone (`blocksExport`): a kind that blocks an export is a collision or a fault, red (coral); a kind that blocks
 * nothing is a CAUTION, aurora (`isCautionKind`): the walls' issues, the clearance deficits, the fragile webs, the board
 * notes. The pill counts the cautions as one figure. A move the stop held short (`move_held`,
 * `SelectionGizmo.stopLines.ts`) is no collision: its line is shown by its own message in the deficit amber (the pill
 * reads Move Held when no collision stands in front of it), counted in nothing but All, for as
 * long as the stop keeps it. Every card is drawn by the one shared card (`BarCard`); a line's fix is data on it
 * (`LineFix`) and the card carries the button (`GeometryHealthBanner.fixes.tsx`). A card between a thumb key and a finger
 * key that the hand's saved thumb moves put there carries a Push clear (`pushClear.ts`); a press that moves nothing says
 * why in the card's recommendation, while the moves stand as they were.
 *
 * ONE CARD A FAULT (`barCards.ts`): a line and its twin on the other half are one card marked BOTH, its bodies named
 * once without the side, one figure, or both where the halves read apart; every figure of the bar (the pill's, the
 * tabs') counts cards. A report with no cards (a craft's) draws each line as its own card.
 *
 * ACCEPTED CAUTIONS (`acceptedCautions.ts`): where the bar takes acceptances (`acceptsCautions`), a caution's card
 * carries an Accept, an error's never, taking every line the card holds. An accepted card stays listed after the
 * standing ones, its tag marked accepted, with an Un-accept; its bodies, on both halves of a mirrored card, are lit only
 * faintly, while the pointer is over the card. A mirrored pair in two states (one half accepted, its twin read worse)
 * is two cards, tagged so. A board whose only cautions are accepted reads clear, the pill green; the count of the
 * accepted cards stands in the caution's tone at the pill's right end whenever there is one.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  ShieldCheck,
  AlertOctagon,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Sliders,
  Sparkles,
  Check,
  RotateCcw,
} from 'lucide-react';
import {
  CLEARANCE_SAFETY_BUFFER_MM,
  isCautionKind,
  isCaseCollision,
  isHeldLine,
  type ClearanceCollisionType,
  type BarLineCard,
  type ClearanceValidationReport,
} from './types';
import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { undoStepName } from '@/stores/keyboardHistory';
import { PoseReadoutView, type PoseReadoutSource } from './poseReadout';
import { LogReadoutView, noteBoardWarnings } from './logReadout';
import { cardSelects, lineNames, pickBody, pickCard, type LastPick, type PickableLine } from './collisionLinePick';
import { LinkedMessage } from './GeometryHealthBanner.names';
import { fixActionsOf, fixInfoOf, pushClearActionsOf, pushClearHandsOf } from './GeometryHealthBanner.fixes';
import { usePushClearRefusal } from './pushClear.store';
import { BarCard, barCardTextOf, type BarCardAction, type BarCardTone } from '@/components/common/BarCard';
import { TONE_FRAME, TONE_TEXT } from '@/components/common/toneSteps';
import { spacingFixOf } from './autoAdjustSpacing';
import { cautionIdentityOf, litBodiesOf, type CautionLine } from './acceptedCautions';
import { acceptCaution, setHoveredAcceptedBodies, unacceptCaution } from './acceptedCautions.store';
import {
  barCardCounts, cardAccepted, cardActLines, cardFiguresApart, cardMessageOf, cardNamesOf, cardNamesSideless, cardsOfReport,
} from './barCards';

/** The tag a collision's card carries, by kind. */
const COLLISION_LABELS: Record<ClearanceCollisionType, string> = {
  rest_intersection: 'Rest Collision',
  clearance_deficit: 'Clearance Deficit',
  move_held: 'Move Held',
  cap_against_case: 'Cap Against Case',
  broken_solid: 'Broken Solid',
  thin_wall: 'Thin Wall',
  baseplate_fit: 'Baseplate Fit',
  walls_issue: 'Walls Issue',
  plate_degraded: 'Plate Degraded',
  walls_failed: 'Walls Failed',
  build_failed: 'Build Failed',
  key_past_lean: 'Key Leans Too Far',
  component_withheld: 'Part Withheld',
  pcb_unread: 'PCB Not Read',
  part_unmounted: 'Part Not Mounted',
  part_misfit: 'Part Does Not Fit',
  part_proud: 'Part Stands Proud',
  faceplate_misfit: 'Faceplate Part Misfit',
  parts_same_face: 'Parts On One Face',
  link_not_needed: 'Link Jack Not Needed',
  assignment_gap: 'Assignment Incomplete',
  assignment_derived: 'Assignment Slot Derived',
  key_no_group: 'Key In No Group',
  cap_unknown_profile: 'Unknown Keycap Profile',
  socket_unknown: 'Unknown Socket',
  encoder_no_part: 'Encoder Names No Part',
  model_unloaded: 'Model Not Loaded',
  thumb_cluster_refused: 'Thumb Cluster Not Shown',
  act_refused: 'Act Refused',
  screw_blocked: 'Screw On A Block',
  foot_blocked: 'Bumpon Out Of Place',
  hole_uncut: 'Hole Cuts Nothing',
  part_failed: 'Part Fails',
  save_refused: 'Save Refused',
  save_warned: 'Saved With A Caution',
  keymap_refused: 'Keymap Edit Refused',
  weight_pocket_omitted: 'Weight Bar Left Out',
  wrist_rest_building: 'Wrist Rest Building',
  tenting_wedge_building: 'Tenting Wedge Building',
  faceplate_unfinished: 'Faceplate Not Finished',
  assign_ask: 'Assign Act Waiting',
  assign_refused: 'Assign Act Refused',
  assign_moved: 'Assign Moved Thumb Keys',
  move_unheld: 'Height Past Its Range',
};

/** A line's card tone by its tier: a blocking line coral, a caution aurora, a held move the deficit amber. */
const toneOf = (type: ClearanceCollisionType): BarCardTone => (isHeldLine(type) ? 'deficit' : isCautionKind(type) ? 'aurora' : 'coral');

export interface GeometryHealthBannerProps {
  report: ClearanceValidationReport;
  onSelectKey?: (keyId: string) => void;
  className?: string;
  /**
   * The banner stands in a bar it shares (the keyboard viewport's) and sizes from it: the pill is as wide as the room
   * it is given, its summary line the part that is cut short, and the open drawer hangs under the whole bar, centred
   * in it, instead of widening the banner and pushing its neighbours. The bar is the drawer's positioned ancestor, so
   * nothing between the two may be positioned.
   */
  fitsBar?: boolean;
  // Board-level notes that don't fit the per-key-pair collision/webbing model -- e.g. a
  // fastener feature that could not be built because required board data is missing ("Cannot generate PCB mount
  // columns -- missing mounting hole data"). Each string is rendered as its own caution row. Never populated from
  // fabricated/fallback data -- presence of a note here means a feature was skipped, not degraded.
  boardWarnings?: string[];
  /** The shown key nodes and the board file's switches, for the POSE entry. Absent: no entry. */
  poseSource?: PoseReadoutSource;
  /** A click on a card selects the bodies its lines name in the viewport's selection (`pickCard`); a scene
   * whose bodies are not the keyboard store's leaves it off and its lines are not clickable. Each name a line's fields carry
   * is a link in its prose that picks that body alone (`GeometryHealthBanner.names.tsx`). */
  linesSelectBodies?: boolean;
  /** A caution's card carries an Accept, an accepted one an Un-accept, written to the loaded board's list
   * (`acceptedCautions.store.ts`); a scene that is no board's leaves it off. */
  acceptsCautions?: boolean;
}

/** The Accept of a standing caution's card, or the Un-accept of an accepted one, each for every line the card holds
 * (`cardActLines`: both halves of a mirrored caution); none for a line that is no caution, or where the bar takes no
 * acceptances. */
function acceptActionsOf(card: BarLineCard<CautionLine>, accepts: boolean): BarCardAction[] {
  if (!accepts || cautionIdentityOf(card.lines[0]) === null) return [];
  const lines = cardActLines(card);
  return cardAccepted(card)
    ? [{ id: 'unaccept', label: 'Un-accept', icon: <RotateCcw className="w-3.5 h-3.5" />, onClick: () => unacceptCaution(lines) }]
    : [{ id: 'accept', label: 'Accept', icon: <Check className="w-3.5 h-3.5" />, onClick: () => acceptCaution(lines) }];
}

/** An accepted card's bodies, on every half the card stands on, are marked faintly in the viewport while the pointer is
 * over it. */
const hoverOf = (card: BarLineCard<CautionLine>) => (cardAccepted(card)
  ? { onMouseEnter: () => setHoveredAcceptedBodies(card.lines.flatMap(litBodiesOf)), onMouseLeave: () => setHoveredAcceptedBodies([]) }
  : {});

/** The words a card's tag adds for its caution state: accepted, or one half of a pair in two states (`barCards.ts`). */
function stateTagOf(card: BarLineCard<CautionLine>): string {
  if (!card.twin) return cardAccepted(card) ? ' (Accepted)' : '';
  return cardAccepted(card) ? ' (Accepted, Other Half Stands)' : ' (Other Half Accepted)';
}

/** Where a card stands: its one half, or BOTH for a mirrored line; a line that names its own place (a craft's) reads that. */
const cardSideOf = (card: BarLineCard<CautionLine>): string => {
  const line = card.lines[0];
  if ('placeName' in line && line.placeName !== undefined) return line.placeName;
  return card.lines.length === 2 ? 'BOTH' : line.side.toUpperCase();
};

/** A two-half card's two figures, as `format` writes one, each with its half; undefined where the card shows one figure. */
function apartFiguresOf(card: BarLineCard<CautionLine>, format: (mm: number) => string): string | undefined {
  const apart = cardFiguresApart(card);
  return apart ? `L ${format(apart[0])} / R ${format(apart[1])}` : undefined;
}

export const GeometryHealthBanner: React.FC<GeometryHealthBannerProps> = ({
  report,
  onSelectKey,
  className = '',
  fitsBar = false,
  boardWarnings = [],
  poseSource,
  linesSelectBodies = false,
  acceptsCautions = false,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  // What the last Auto-Fix Spacing left or could not give (`spacingFixOf`), shown under its button until the next press.
  const [spacingNotes, setSpacingNotes] = useState<readonly string[]>([]);
  // A card that leaves the drawer under the pointer leaves no faint mark behind.
  useEffect(() => {
    if (!isExpanded) setHoveredAcceptedBodies([]);
  }, [isExpanded]);
  useEffect(() => () => setHoveredAcceptedBodies([]), []);
  const [activeTab, setActiveTab] = useState<'all' | 'collisions' | 'deficits' | 'webbing' | 'pose' | 'log'>('all');
  const {
    columnSpacing,
    rowSpacing,
    updateParams,
    setSelectedKey,
  } = useKeyboardStore(useShallow((s) => ({
    columnSpacing: s.columnSpacing,
    rowSpacing: s.rowSpacing,
    updateParams: s.updateParams,
    setSelectedKey: s.setSelectedKey,
  })));

  // The bar's board warnings are the log's engine notes, the log naming the board shown; the capture runs whether or
  // not the bar is open.
  const boardWarningsKey = boardWarnings.join('\n');
  const warnedBoardId = useBoardStore((b) => b.activeBoardId);
  useEffect(() => {
    noteBoardWarnings(boardWarningsKey === '' ? [] : boardWarningsKey.split('\n'), warnedBoardId);
  }, [boardWarningsKey, warnedBoardId]);
  const isReadoutTab = activeTab === 'pose' || activeTab === 'log';
  const lastPick = useRef<LastPick | null>(null);
  // Where a card's lines name a body the viewport can select, a click on the card picks the bodies of every line it
  // holds, both halves' on a card of both (`pickCard`).
  const selectOf = (lines: readonly PickableLine[]) => (linesSelectBodies && cardSelects(lines) ? () => pickCard(lines, lastPick) : undefined);
  // A line's prose with the names its fields carry as links in the line's tone: a click on one picks that body alone
  // (`pickBody`). A scene whose lines select nothing draws the prose plain.
  // A two-half card's prose is its left line's, said of both halves (`cardMessageOf`): a name it gives without the side
  // links the left half's body.
  const proseOf = (line: PickableLine, message: string, tone: BarCardTone, sideless = false) => {
    const names = linesSelectBodies ? lineNames(line) : [];
    const linked = sideless ? [...names, ...names.map((n) => ({ ...n, text: n.text.replace(/^[LR]_/, '') }))] : names;
    return (
      <LinkedMessage
        message={message}
        names={linked}
        toneClass={barCardTextOf(tone)}
        onPick={(body) => pickBody(line, body, lastPick)}
      />
    );
  };

  const {
    isValid: reportIsValid,
    hasCollisions,
    totalDeficits,
    totalWarnings,
    collisions,
    thinWebs,
    evaluatedPairsCount,
    executionTimeMs,
  } = report;
  // A line whose fix is an undo offers the undo of the last step, named (`undoStepName`): the way back from an edit the
  // case could not be built after, with the work before it kept.
  const hasUndoFix = collisions.some((c) => c.fix?.kind === 'undo');
  // A move the stop held short: a line of its own, never a collision (`SelectionGizmo.stopLines.ts`). The pill shows it
  // by its message when no collision stands in front of it.
  const held = report.held ?? [];
  const hasHeld = held.length > 0;
  const showsHeld = hasHeld && !hasCollisions;
  const activeBoard = useBoardStore((b) => b.activeBoard);
  const undoName = useKeyboardStore((s) => (hasUndoFix ? undoStepName(s, activeBoard) : null));
  const undo = useKeyboardStore((s) => s.undo);
  // Why the last Push clear moved nothing, on the card it was pressed on, while the moves it read stand.
  const pushClearRefusalOf = usePushClearRefusal();
  // How far the thumb clearance step moved each half's cluster -- informational,
  // never counted as a warning.
  const thumbClearanceNotes = report.poseNotes ?? [];

  // The pill's one-line detail: the first blocking line, else the first caution that stands (an accepted one is no
  // longer the pill's).
  // The bar's cards, one a fault (`barCards.ts`): a mirrored line is one card; every figure of the bar counts cards.
  const cards = cardsOfReport(report);
  const counts = barCardCounts(cards);
  const isCaution = (c: (typeof collisions)[number]) => isCautionKind(c.collisionType);
  const firstCard = cards.collisions.find((card) => !isCaution(card.lines[0]))
    ?? cards.collisions.find((card) => isCaution(card.lines[0]) && !cardAccepted(card));
  const firstShown = firstCard?.lines[0] ?? collisions[0];
  const standingWebs = thinWebs.filter((w) => !w.accepted);
  // The accepted cards, a mirrored caution one: the figure at the pill's right end.
  const acceptedCount = counts.accepted;
  // A list's cards in the order the drawer shows them: the standing cards, then the accepted.
  const standingFirst = <T extends CautionLine>(list: readonly BarLineCard<T>[]): BarLineCard<T>[] =>
    [...list.filter((c) => !cardAccepted(c)), ...list.filter(cardAccepted)];

  const hasBoardWarnings = boardWarnings.length > 0;
  const isValid = reportIsValid && !hasBoardWarnings && !hasHeld;
  // The cautions as the pill counts them: the standing caution cards, the fragile webs' and the board notes, one figure.
  const cautionCount = counts.cautions + counts.webs + boardWarnings.length;

  // Only a key pair's collision or a thin web is cured by spacing: a case failure is not.
  const canAdjustSpacing = collisions.some((c) => !isCaseCollision(c.collisionType)) || thinWebs.length > 0;

  const handleSelectKey = (keyId: string) => {
    if (onSelectKey) {
      onSelectKey(keyId);
    } else {
      setSelectedKey(keyId);
    }
  };

  const handleAutoAdjustSpacing = () => {
    const fix = spacingFixOf(collisions, thinWebs, columnSpacing, rowSpacing);
    setSpacingNotes(fix.notes);
    updateParams({ columnSpacing: fix.columnSpacing, rowSpacing: fix.rowSpacing });
  };

  return (
    <div data-collisions-bar className={`flex flex-col items-center transition-all duration-200 ${fitsBar ? 'w-full min-w-min max-w-[36rem]' : 'relative max-w-[92vw] md:max-w-3xl'} ${className}`}>
      {/* Compact HUD Status Pill */}
      <div
        className={`flex items-center gap-2.5 ${fitsBar ? 'w-full' : ''} px-3.5 py-1.5 rounded-full border backdrop-blur-md shadow-lg cursor-pointer transition-all ${
          isValid
            ? 'bg-card/90 border-sage/40 text-sage hover:border-sage'
            : hasCollisions
            ? 'bg-card/95 border-coral/60 text-coral hover:border-coral'
            : showsHeld
            ? 'bg-card/95 border-deficit/60 text-deficit hover:border-deficit'
            : 'bg-card/95 border-aurora/60 text-aurora hover:border-aurora'
        }`}
        onClick={() => setIsExpanded(!isExpanded)}
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            setIsExpanded(!isExpanded);
          }
        }}
      >
        {/* Status Icon */}
        {isValid ? (
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-sage stroke-[2.2]" />
            <span className="text-xs-plus font-mono font-bold tracking-wider uppercase text-sage">
              Geometry Verified
            </span>
          </div>
        ) : hasCollisions ? (
          <div className="flex items-center gap-1.5">
            <div className="relative flex items-center justify-center">
              <span className="animate-ping absolute inline-flex h-2.5 w-2.5 rounded-full bg-coral opacity-75" />
              <AlertOctagon className="w-4 h-4 text-coral stroke-[2.2] relative" />
            </div>
            <span className="text-xs-plus font-mono font-bold tracking-wider uppercase text-coral">
              {counts.errors} {counts.errors === 1 ? 'Collision' : 'Collisions'}
            </span>
          </div>
        ) : showsHeld ? (
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-deficit stroke-[2.2]" />
            <span className="text-xs-plus font-mono font-bold tracking-wider uppercase text-deficit">
              Move Held
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <div className="relative flex items-center justify-center">
              <span className="animate-ping absolute inline-flex h-2.5 w-2.5 rounded-full bg-aurora opacity-75" />
              <AlertTriangle className="w-4 h-4 text-aurora stroke-[2.2] relative" />
            </div>
            <span className="text-xs-plus font-mono font-bold tracking-wider uppercase text-aurora">
              {cautionCount} {cautionCount === 1 ? 'Caution' : 'Cautions'}
            </span>
          </div>
        )}

        <span className="text-glacier/30 text-xs">|</span>

        {/* Telemetry Summary Text */}
        <span className={`text-xs-plus font-mono text-wool truncate ${fitsBar ? 'w-0 grow' : 'max-w-[220px] sm:max-w-[320px]'}`}>
          {isValid ? (
            thumbClearanceNotes.length > 0
              ? `Zero clearance collisions | ${thumbClearanceNotes[0]}`
              : acceptedCount > 0
              ? 'Zero clearance collisions (0.5mm buffer) | Accepted cautions only'
              : 'Zero clearance collisions (0.5mm buffer) | Safe webbing'
          ) : showsHeld ? (
            held[0].message
          ) : (hasCollisions || totalDeficits > 0) && isCaseCollision(firstShown.collisionType) ? (
            firstCard ? cardMessageOf(firstCard) : firstShown.message
          ) : hasCollisions || totalDeficits > 0 ? (
            `${firstShown.labelA} & ${firstShown.labelB}: ${
              firstShown.penetrationDepthMm > 0
                ? `${firstShown.penetrationDepthMm.toFixed(2)}mm penetration`
                : `${firstShown.clearanceDeficitMm.toFixed(2)}mm deficit`
            }`
          ) : totalWarnings > 0 ? (
            `${standingWebs[0].labelA} & ${standingWebs[0].labelB}: throat ${standingWebs[0].throatThicknessMm.toFixed(2)}mm`
          ) : (
            boardWarnings[0]
          )}
        </span>

        {/* The accepted cautions' count, in the caution's tone, whatever the pill reads: what is hidden is never gone */}
        {acceptedCount > 0 && (
          <span className={`px-1.5 py-0.5 rounded text-2xs font-mono font-semibold border ${TONE_FRAME.aurora.badge} ${TONE_TEXT.aurora}`}>
            {acceptedCount}
          </span>
        )}

        {/* Expand / Collapse Button */}
        <div className="flex items-center gap-1 pl-1 text-glacier/70 hover:text-pastel">
          {isExpanded ? (
            <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
          )}
        </div>
      </div>

      {/* Expanded Diagnostics Drawer Popover */}
      {isExpanded && (
        <div className={`mt-2 w-full bg-card/95 backdrop-blur-xl border border-glacier/30 rounded-xl p-4 shadow-2xl text-xs font-mono text-wool animate-in fade-in slide-in-from-top-2 duration-150 ${fitsBar ? 'absolute top-full left-0 right-0 mx-auto max-w-[48rem]' : ''}`}>
          {/* Header & Filter Tabs */}
          <div className="flex items-center justify-between pb-3 border-b border-glacier/20">
            <div className="flex items-center gap-2">
              <span className="text-pastel font-bold tracking-wide">
                Geometric Validation Telemetry
              </span>
              <span className="text-2xs text-glacier/60 bg-form px-2 py-0.5 rounded border border-glacier/15">
                {evaluatedPairsCount} pairs within reach ({executionTimeMs.toFixed(1)}ms)
              </span>
            </div>

            <div className="flex items-stretch gap-1 bg-form p-0.5 rounded-lg border border-glacier/20 text-xs">
              <button
                onClick={() => setActiveTab('all')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                  activeTab === 'all'
                    ? 'bg-waters text-void font-bold'
                    : 'text-wool hover:text-pastel'
                }`}
              >
                <span>All</span>
                <span>({cards.collisions.length + cards.thinWebs.length + held.length})</span>
              </button>
              <button
                onClick={() => setActiveTab('collisions')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                  activeTab === 'collisions'
                    ? 'bg-coral text-void font-bold'
                    : 'text-wool hover:text-coral'
                }`}
              >
                <span>Collisions</span>
                <span>({counts.errors})</span>
              </button>
              <button
                onClick={() => setActiveTab('deficits')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                  activeTab === 'deficits'
                    ? 'bg-aurora text-void font-bold'
                    : 'text-wool hover:text-aurora'
                }`}
              >
                <span>Cautions</span>
                <span>({cards.collisions.filter((c) => isCaution(c.lines[0])).length})</span>
              </button>
              <button
                onClick={() => setActiveTab('webbing')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                  activeTab === 'webbing'
                    ? 'bg-aurora text-void font-bold'
                    : 'text-wool hover:text-aurora'
                }`}
              >
                <span>Webbing</span>
                <span>({cards.thinWebs.length})</span>
              </button>
              {poseSource && (
                <button
                  onClick={() => setActiveTab('pose')}
                  className={`px-2.5 py-1 rounded transition whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                    activeTab === 'pose'
                      ? 'bg-sage text-void font-bold'
                      : 'text-wool hover:text-sage'
                  }`}
                >
                  POSE
                </button>
              )}
              <button
                onClick={() => setActiveTab('log')}
                className={`px-2.5 py-1 rounded transition whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                  activeTab === 'log'
                    ? 'bg-sage text-void font-bold'
                    : 'text-wool hover:text-sage'
                }`}
              >
                LOG
              </button>
            </div>
          </div>

          {/* Quick Auto-Fix Action if errors exist -- spacing adjustment only helps collisions/webbing */}
          {canAdjustSpacing && !isReadoutTab && (
            <div className="mt-3 p-2.5 rounded-lg bg-waters/10 border border-waters/25 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-waters">
                <Sliders className="w-4 h-4 flex-shrink-0" />
                <span className="text-xs-plus font-sans">
                  Apply parametric clearance offsets to spacing parameters automatically:
                </span>
              </div>
              <button
                onClick={handleAutoAdjustSpacing}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-waters text-void font-bold rounded text-2xs hover:bg-waters/80 transition flex-shrink-0"
              >
                <Sparkles className="w-3 h-3" />
                Auto-Fix Spacing
              </button>
            </div>
          )}
          {canAdjustSpacing && !isReadoutTab && spacingNotes.length > 0 && (
            <ul className="mt-1.5 px-2.5 text-2xs font-sans text-aurora list-disc list-inside">
              {spacingNotes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          )}

          {activeTab === 'pose' && poseSource && (
            <PoseReadoutView source={poseSource} onSelectKey={handleSelectKey} />
          )}

          {activeTab === 'log' && <LogReadoutView />}

          {/* Itemized Collision & Warning Cards */}
          {!isReadoutTab && (
          <div className="mt-3 max-h-72 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar">
            {/* Board-Level Warnings -- not tied to a key pair, so shown regardless of tab filter */}
            {boardWarnings.map((warning, idx) => (
              <BarCard key={`board-warning-${idx}`} tone="aurora" badge="Board Warning" prose={warning} />
            ))}

            {/* The pose's notes (the thumb clearance step, a turn limit, a check not run) -- informational, shown regardless of tab filter */}
            {thumbClearanceNotes.map((note, idx) => (
              <BarCard key={`pose-note-${idx}`} tone="waters" badge="Pose Note" prose={note} />
            ))}

            {isValid && acceptedCount === 0 && (
              <div className="py-6 flex flex-col items-center justify-center text-center text-sage gap-2">
                <ShieldCheck className="w-8 h-8 stroke-[1.8]" />
                <p className="text-sm font-bold text-pastel">All Clearances Verified</p>
                <p className="text-xs-plus text-wool/80 max-w-md">
                  Every pair of keys stands more than {CLEARANCE_SAFETY_BUFFER_MM.toFixed(1)}mm apart at rest, each cap
                  swept down through its full press, and every web between two sockets is at least{' '}
                  {SOCKET_WEB_MIN_MM.toFixed(1)}mm thick.
                </p>
              </div>
            )}

            {/* The held moves first, then the collisions' cards: one card for all, a held move never counted a collision; a
                held move's card wears the deficit amber, a caution aurora, a blocking line coral; the accepted cards
                last. A mirrored line is one card marked BOTH, its bodies named once without the side; its click picks
                both halves' bodies, its names the left half's. */}
            {[
              ...(activeTab === 'all' ? held.map((h) => ({ lines: [h] })) : []),
              ...(activeTab === 'all' || activeTab === 'collisions' || activeTab === 'deficits'
                ? standingFirst(cards.collisions.filter((card) => activeTab === 'all' || (activeTab === 'deficits') === isCaution(card.lines[0])))
                : []),
            ].map((card: BarLineCard<(typeof collisions)[number]>, idx) => {
              const c = card.lines[0];
              const tone = toneOf(c.collisionType);
              const sideless = cardNamesSideless(card);
              const names = cardNamesOf(card);
              const message = cardMessageOf(card);
              const pushHands = pushClearHandsOf(card);
              const pushRefusal = pushHands.length > 0 ? pushClearRefusalOf(pushHands) : null;
              return (
                <div key={`collision-${idx}`} {...hoverOf(card)}>
                <BarCard
                  tone={tone}
                  badge={`${COLLISION_LABELS[c.collisionType]}${stateTagOf(card)}`}
                  title={c.collisionType === 'part_failed'
                    ? `[${c.labelA}]`
                    : isCaseCollision(c.collisionType)
                    ? `${cardSideOf(card)}: [${sideless ? names.join(', ') || c.labelA : c.labelA}]`
                    : sideless && names.length === 2
                    ? <>{cardSideOf(card)}: [{names[0]}] &harr; [{names[1]}]</>
                    : <>{cardSideOf(card)}: [{c.labelA}] &harr; [{c.labelB}]</>}
                  measurement={apartFiguresOf(card, (mm) => `${mm >= 0 ? '+' : ''}${mm.toFixed(2)}mm`)
                    ?? (!isCaseCollision(c.collisionType) || c.penetrationDepthMm > 0
                      ? (c.penetrationDepthMm > 0
                        ? `-${c.penetrationDepthMm.toFixed(2)}mm penetration`
                        : `+${c.clearanceMm.toFixed(2)}mm clearance`)
                      : undefined)}
                  focus={c.keyIdA !== ''
                    ? { title: c.collisionType === 'part_failed' ? 'Focus Part in Viewport' : 'Focus Key in Viewport', onClick: () => handleSelectKey(c.keyIdA) }
                    : undefined}
                  info={fixInfoOf(c.fix)}
                  prose={proseOf(c, message, tone, sideless)}
                  actions={[...fixActionsOf(c.fix, undoName, undo), ...pushClearActionsOf(card), ...acceptActionsOf(card, acceptsCautions)]}
                  recommendation={pushRefusal ?? c.recommendation}
                  onSelect={selectOf(card.lines)}
                />
                </div>
              );
            })}

            {/* Fragile Webbing cards, the accepted last */}
            {(activeTab === 'all' || activeTab === 'webbing') &&
              standingFirst(cards.thinWebs).map((card, idx) => {
                const w = card.lines[0];
                const sideless = cardNamesSideless(card);
                const names = cardNamesOf(card);
                return (
                  <div key={`web-${idx}`} {...hoverOf(card)}>
                  <BarCard
                    tone="aurora"
                    badge={`Fragile Web (${w.bridgeType})${stateTagOf(card)}`}
                    title={sideless && names.length === 2
                      ? <>{cardSideOf(card)}: [{names[0]}] &harr; [{names[1]}]</>
                      : <>{cardSideOf(card)}: [{w.labelA}] &harr; [{w.labelB}]</>}
                    measurement={`${apartFiguresOf(card, (mm) => `${mm.toFixed(2)}mm`) ?? `${w.throatThicknessMm.toFixed(2)}mm`} / ${w.minRequiredMm.toFixed(2)}mm`}
                    focus={{ title: 'Focus Socket in Viewport', onClick: () => handleSelectKey(w.keyIdA) }}
                    prose={proseOf(w, cardMessageOf(card), 'aurora', sideless)}
                    actions={acceptActionsOf(card, acceptsCautions)}
                    recommendation={w.recommendation}
                    onSelect={selectOf(card.lines)}
                  />
                  </div>
                );
              })}
          </div>
          )}

          {/* Footer Telemetry Notes */}
          {!isReadoutTab && (
          <div className="mt-3 pt-2 border-t border-glacier/20 flex items-center justify-between text-2xs text-glacier/50">
            <span>Safety buffer: {CLEARANCE_SAFETY_BUFFER_MM.toFixed(1)}mm | Web minimum: {SOCKET_WEB_MIN_MM.toFixed(1)}mm, every switch</span>
            <span>Keep-out boxes (SAT), swept through travel</span>
          </div>
          )}
        </div>
      )}
    </div>
  );
};
