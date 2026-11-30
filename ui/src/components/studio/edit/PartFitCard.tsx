/**
 * The Part fit card: the Edit menu's card for the selected part (an MCU, a TRRS, a power switch, any part to come),
 * made on selection and shown only while a part is selected; a key's selection never shows it. A row of buttons names
 * the part's BOX, on a part standing on a wall its WALL room and, on a PCB board's controller, its FACEPLATE cut; one set
 * of sliders adjusts the chosen one, set to the numbers its part folder declares:
 *
 * - the box: its clearance on each face (`sides`, the wall end, the inboard end, `below`, `over`; `box.clearanceMm`);
 * - the wall room (a part standing on a wall): the gap it keeps off the parts seated before it at its landing, the
 *   height its sleeve is cut round the keys over its body and the margin its arms' blocks keep inside the case's outer
 *   face (`wall.fitMm`; a part with no arm has no margin to set);
 * - the faceplate cut (a PCB board's controller): the Cut Through toggle, the selected half's; the cut itself is the box;
 * - the insert (a part standing on the baseplate whose screw comes in more than one insert length, the battery holder):
 *   the length its baseplate's hole is cut for, one stop per length (`standingInsertLengthsMm`), its folder's marked;
 *   the hole is that length and the expansion gap (`mountToWall.faceplateBase.ts`).
 *
 * A part on a wall carries its windows and bores in its own model, so it has no cut to adjust. The numbers the user
 * moves are that instance's own (`LykillPartFit`, saved with its record, per engine and per half): the box (`mountToWall.box.ts`) and the wall
 * rule, the sleeve and the arms (`mountToWall.fit.ts`) read them. A slider's number moves live and is written on release,
 * as the part gizmo's move is, so the box and the case rebuild once per edit. Reset puts the declared numbers back.
 *
 * FIT TO MOUNT (a part with a board in its mount: an MCU on its mount): the header's button turns the mode on; the part
 * gizmo then moves the part's board inside its mount, in the mount's frame, with no turn (`SelectionGizmo.fit.tsx`), and
 * the card shows the three figures in place of the Box and Wall choices: across, up and along, mm to 0.01
 * (`partFitStore.ts`, kept in the session when the mode ends). Escape or the button again ends the mode. A part with no
 * board in a mount has the button disabled, its (i) saying why. In the repository version the card's own Save beside the
 * figures writes them to the part's folder through the dev server (`PartFitCard.save.ts`), apart from the board's Save;
 * the card names the file written or the reason it was not, and the session's figures stay as shown, as the folder's are
 * read when the app loads. The site version, which writes no file, draws no Save.
 *
 * The same card serves a craft through the edit module's craft seam (`useCraftEditSource`): the craft's selection set,
 * the anchor part's figures shown, a slider's edit written to every part of the set boxed as the anchor is
 * (`craftFitSource`), its box over its catalog entry's, in the craft's file (`SmidPart.fit`); a switch's box is the key's keep-out
 * box, its Sides, Below and Over set over none declared (`CRAFT_SWITCH_CLEARANCE`). The craft's collision check reads
 * both (`craftBox.clearance.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Move3d, Save } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { SliderCard } from '@/components/common/SliderCard';
import { selectIsPcbRendered, useKeyboardStore } from '@/stores/keyboardStore';
import { selectedPartOf } from '@/stores/keyboardStore/selectionActions';
import { useBoardStore } from '@/stores/boardStore';
import { usePartFitStore } from '@/stores/partFitStore';
import { isPcbTierBoard } from '@/data/boardLoader';
import { mcuBayPoseOf } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { isPcbPartOption, partOptionOf, standsOnSurface } from '@/data/wallPartKinds';
import { INSERT_EXPANSION_GAP_MM, standingInsertLengthsMm } from '@/data/hardwareCatalog';
import { isSmidSwitch, type SmidPart } from '@/types/lykillSmid';
import { declaredClearanceOf } from '@/components/viewport/mountToWall/mountToWall.box';
import {
  BOX_CLEARANCE_FIELDS, WALL_FIT_FIELDS, declaredInsertLengthOf, declaredWallFitOf, fitClearanceOf, fitInsertLengthOf, fitOfEngine, fitWallOf, fitWithClearance,
  fitWithInsertLength, fitWithWall,
} from '@/components/viewport/mountToWall/mountToWall.fit';
import { partFlagOf } from '@/components/viewport/mountToWall/mountToWall.partFlags';
import { partFitScopeOf } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { useSeatEngine } from '@/components/viewport/mountToWall';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { craftPartNameOf, fitCraftParts, type CraftGroupMember } from '@/components/studio/craft/craftPlacing';
import { useCraftEditSource } from './EditKeyTab.group';
import { ActionButton } from './EditNudgeSection.actions';
import { postPartFit, type PartFitOutcome } from './PartFitCard.save';
import { isDirectDragging } from '@/components/viewport/SelectionGizmo/SelectionGizmo.directDrag';
import { TONE_HOVER, TONE_SELECTED } from '@/components/common/toneSteps';
import type { SliderCardSlider } from '@/components/common/SliderCard.sliders';
import type { LykillBoxClearance, LykillPartFit, LykillWallFit } from '@/types/lykillBoard.partSeat';
import type { KeyBoxClearance } from '@/components/viewport/validation/types';
import { CRAFT_SWITCH_CLEARANCE } from '@/components/viewport/CraftCanvas/craftPanel.parts';

const BOX = 'box';
const WALL = 'wall';
const FACEPLATE = 'faceplate';
const INSERT = 'insert';

/** What the Insert choice's slider does (a part standing on the baseplate). */
const INSERT_INFO = `The heat insert's length the baseplate's hole under the part is cut for: the hole is this length and a ${INSERT_EXPANSION_GAP_MM.toFixed(1)} mm expansion gap deep, blind from the baseplate's inner face. A hole as deep as the baseplate or deeper opens through its underside, and the bar names it. The mark is the length the part's folder declares.`;

/** Each clearance face as the card labels it. */
const FACE_LABELS: Record<keyof LykillBoxClearance, string> = {
  sides: 'Sides', face: 'Wall End', back: 'Inboard End', below: 'Floor Clearance', over: 'Over',
};

/** What each clearance face's slider does; a face whose label says it has none. */
const FACE_INFO: Partial<Record<keyof LykillBoxClearance, string>> = {
  face: 'The room kept clear at the part\'s face toward the wall, where its port is.',
  back: 'The room kept clear at the part\'s inboard end, the end away from the wall. The wall grows only where the part\'s keep-out reaches the keys above it: a box too short inboard meets no key, and a part the wall cannot hold at its height stands proud of it.',
  below: 'The room kept clear under the part, measured from its bottom: the underside of its main body, never its pins or pegs. 0 is flush with the bottom; more cuts deeper, into the wall below it.',
  over: 'The room kept clear over the part, opposite Floor Clearance.',
};

/** The faces of a craft's switch's box the card sets: a key's keep-out box has no wall end. */
const KEY_BOX_FIELDS = ['sides', 'below', 'over'] as const satisfies readonly (keyof KeyBoxClearance)[];

/** Each face of a switch's box as the card labels it. */
const KEY_FACE_LABELS: Record<keyof KeyBoxClearance, string> = { sides: 'Sides', below: 'Below', over: 'Over' };

/** What each face of a switch's box does. */
const KEY_FACE_INFO: Record<keyof KeyBoxClearance, string> = {
  sides: 'The room kept clear round the switch on every side: its body under the panel and its keycap, widened by this.',
  below: 'The room kept clear under the switch, past what the key\'s rule keeps under its base inside the box.',
  over: 'The room kept clear over the keycap\'s top.',
};

const KEY_INFO = {
  title: 'Part fit',
  content: 'A switch on a panel is boxed as a key on a board is: its switch body under the panel and its keycap swept to full press. These sliders widen that box, and the collision check reads it against every other part of the craft. Every slider starts at 0, the key\'s box as it is; Reset puts them all back.',
};

/** Each wall figure as the card labels it. */
const WALL_LABELS: Record<keyof LykillWallFit, string> = {
  landing: 'Landing Gap', keepOutOver: 'Key Keep-Out Over', blockOuterMargin: 'Arm Margin',
};

/** What each wall figure's slider does. */
const WALL_INFO: Record<keyof LykillWallFit, string> = {
  landing: 'The room kept between the part and the parts seated before it, where it lands with no seat of its own. It moves the landing point, and Auto Attach\'s places.',
  keepOutOver: 'How far over the part\'s body the keys\' keep-outs cut its sleeve: the sleeve is trimmed round a key this far past the part\'s top.',
  blockOuterMargin: 'How far short of the case\'s outer face each of the part\'s arm blocks stops, so an arm never shows through the outside.',
};

/** The slider and stepper step, mm (half-millimetre moves), and the figures' decimals. */
const STEP_MM = 0.5;
const DECIMALS = 2;

/** A clearance slider runs from 0 to 10 mm on every face, or to the declared figure where a folder declares more. */
const CLEARANCE_MAX_MM = 10;
const clearanceMaxMm = (declaredMm: number): number => Math.max(CLEARANCE_MAX_MM, declaredMm);

const INFO = {
  title: 'Part fit',
  content: 'The selected part\'s own numbers over the ones it declares: its box, the room kept clear round it, on a wall the room it keeps there, and on a part standing on the baseplate the insert its hole is cut for. A wall grows only where the part\'s keep-out reaches the keys above it: extend the box\'s inboard end, or move the part under a key, when the bar says it stands proud. Every slider starts at the declared number and marks it; Reset puts them all back. The figures are the selected half\'s: with Left Half or Right Half selected a slider moves that half alone, with Both Halves it moves both.',
};

/** What the Faceplate choice does, added to the card's info where the part carries a faceplate cut. */
const FACEPLATE_INFO = 'The faceplate cut is the box offset by its clearances: set them under Box. Cut Through takes the cut through the plate over the part.';

const SAVE_INFO ='Writes these three figures to the part\'s folder; the board file is untouched. The app reads the folder\'s figures when it loads; this session keeps the figures shown.';

const FIT_INFO_REPOSITORY = 'Move this part inside its mount with the gizmo; the figures below are what a save would write to the part\'s folder. Escape or this button again ends it, and the figures stay for this session.';
const FIT_INFO_SITE = 'Move this part inside its mount with the gizmo; the figures below are the fit it holds. Escape or this button again ends it, and the figures stay for this session.';
const FIT_INFO = __LYKILL_SITE__ ? FIT_INFO_SITE : FIT_INFO_REPOSITORY;

/** The three figures of the mode: the mount's axes as its model is drawn, each in the axis tone the gizmo's handle wears. */
const FIT_FIGURES = [
  { axis: 'x', label: 'Across', tone: 'text-coral' },
  { axis: 'y', label: 'Up', tone: 'text-sage' },
  { axis: 'z', label: 'Along', tone: 'text-cobalt' },
] as const;

/** A slider's edit of a fit: the part's own fit (undefined: the declared numbers) made the fit it writes. The source
 * applies it to each part it writes, so one slider sets one figure and every other figure stays each part's own. */
type FitWrite = (fit: LykillPartFit | undefined) => LykillPartFit | undefined;

/** Whether `fit` holds any figure of its own over the declared ones. */
const fitOverridden = (fit: LykillPartFit | undefined): boolean => !!fit?.box || !!fit?.wall || fit?.insertLengthMm !== undefined;

/**
 * What the card reads and writes for the selected part, from the keyboard or a craft: the part (its catalog entry and
 * its own numbers), whether it is boxed on a PCB board's PCB, and the writes of its fit and its reset; a PCB board's
 * controller that cuts the faceplate also carries the writer of its Cut Through (`setCutThrough`, else null).
 */
interface PartFitSource {
  part: Pick<PartInstance, 'id' | 'kind' | 'type' | 'socket' | 'faceplate'>;
  /** The part's own numbers the card shows and writes over: the SELECTED half's (a half with none of its own reads
   * `both`'s), a craft part's own. */
  fit: LykillPartFit | undefined;
  /** Whether the part's Cut Through is on for the selected half, as `fit` is read; false in a craft. */
  cutThrough: boolean;
  /** The half the part is selected on (Fit to Mount's gizmo stands there); null in a craft, which has no mount to fit. */
  side: 'left' | 'right' | null;
  pcbBoard: boolean;
  /** Whether the part can stand on a wall of a board's case (a craft's part is set in no wall). */
  wallBoard: boolean;
  /** Whether the part is a craft's switch, boxed as a key is (`CRAFT_SWITCH_CLEARANCE`): its sides, below and over. */
  keyBox: boolean;
  /** Writes a slider's edit to every part the card acts on, one undo step. */
  setFit: (write: FitWrite) => void;
  setCutThrough: ((on: boolean) => void) | null;
  reset: () => void;
  /** Whether any part the card acts on holds a figure of its own (or Cut Through on): what Reset would put back. */
  canReset: boolean;
  /** Why parts of the selection take none of the card's writes, shown on the card; null where every one does. */
  note: string | null;
}

const PartFitBody: React.FC<{ source: PartFitSource }> = ({ source }) => {
  const { part, fit, cutThrough, side, pcbBoard, wallBoard, keyBox, setFit, setCutThrough, reset, canReset } = source;
  const setNote = source.note === null ? null : <p className="text-3xs text-wool/70 font-sans leading-relaxed">{source.note}</p>;
  const [chosen, setChosen] = useState<string>(BOX);
  // The number under the user's hand while a slider is held: shown live, written (and the box rebuilt) on release.
  const [held, setHeld] = useState<{ id: string; value: number } | null>(null);
  // The card's own Save of the fit: the request in flight, and what the last one came to.
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<PartFitOutcome | null>(null);
  const fitting = usePartFitStore((s) => s.fitToMount?.partId === part.id);
  const figures = usePartFitStore((s) => s.fitSeats[part.id]);
  const { enterFit, exitFit } = usePartFitStore.getState();

  // Escape ends the mode (a direct drag's own Escape, which cancels the drag, comes first); the card leaving ends it too.
  useEffect(() => {
    if (!fitting) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || isDirectDragging()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      usePartFitStore.getState().exitFit();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      usePartFitStore.getState().exitFit();
    };
  }, [fitting]);

  /** One slider of `id` at its figure: its `now` number (the held one while the hand is on it), its `declared` one, and
   * `write` of the fit a release makes. */
  const sliderOf = (id: string, label: string, info: string | undefined, now: number, declared: number, write: (v: number) => FitWrite): SliderCardSlider => ({
    id, label, info: info === undefined ? undefined : { title: label, content: info }, value: held?.id === id ? held.value : now, min: 0,
    max: clearanceMaxMm(declared), step: STEP_MM, decimals: DECIMALS, declared,
    onChange: (v: number) => setHeld({ id, value: v }),
    onCommit: (v: number) => {
      setHeld(null);
      if (v !== now) setFit(write(v));
    },
  });

  // A craft's switch is a key: its box is the key's keep-out box, with its own room round it over none declared.
  if (keyBox) {
    const now = fitClearanceOf(CRAFT_SWITCH_CLEARANCE, fit);
    const sliders = KEY_BOX_FIELDS.map((face) => sliderOf(
      face, KEY_FACE_LABELS[face], KEY_FACE_INFO[face], now[face], CRAFT_SWITCH_CLEARANCE[face],
      (v) => (own) => fitWithClearance(own, face, v, CRAFT_SWITCH_CLEARANCE[face]),
    ));
    return <SliderCard title="Part fit" info={KEY_INFO} colorTheme="glacier" sliders={sliders} onReset={reset} resetDisabled={!canReset}>{setNote}</SliderCard>;
  }
  // Past the switch branch alone: a switch is no wall part, so the catalog has no option for it.
  const option = partOptionOf(part);
  if (!option) {
    return <SliderCard title="Part fit" info={INFO} colorTheme="glacier" sliders={[]} onReset={reset} resetDisabled><p className="text-xs text-wool/80">{part.type} is not in its registry.</p>{setNote}</SliderCard>;
  }
  // A PCB part on a PCB board is boxed on its PCB (`pcbOptionBoxOf`), as its cut and its room read it.
  const pcbBoxed = pcbBoard && isPcbPartOption(part.kind, option);
  const declaredBox = declaredClearanceOf(option, pcbBoxed);
  // The wall room reaches a part standing on a wall of the case: not a PCB part, not a part set in the faceplate.
  const onWall = wallBoard && !pcbBoxed && !part.faceplate && option.mount !== null;
  // A part standing on the baseplate whose screw comes in more than one insert length takes its own on the Insert choice.
  const insertLengths = wallBoard && standsOnSurface(part) && option.insertScrew !== undefined ? standingInsertLengthsMm(option.insertScrew) : [];
  const options = [
    { id: BOX, label: 'Box' },
    ...(onWall ? [{ id: WALL, label: 'Wall' }] : []),
    ...(setCutThrough ? [{ id: FACEPLATE, label: 'Faceplate' }] : []),
    ...(insertLengths.length > 1 ? [{ id: INSERT, label: 'Insert' }] : []),
  ];
  const activeId = options.some((o) => o.id === chosen) ? chosen : BOX;

  const boxSliders = (): SliderCardSlider[] => {
    if ('missing' in declaredBox) return [];
    const now = fitClearanceOf(declaredBox.clearance, fit);
    return BOX_CLEARANCE_FIELDS.map((face) => sliderOf(
      face, FACE_LABELS[face], FACE_INFO[face], now[face], declaredBox.clearance[face],
      (v) => (own) => fitWithClearance(own, face, v, declaredBox.clearance[face]),
    ));
  };

  const wallSliders = (): SliderCardSlider[] => {
    const declared = declaredWallFitOf(option);
    const now = fitWallOf(declared, fit);
    return WALL_FIT_FIELDS.filter((figure) => figure !== 'blockOuterMargin' || (option.mount?.arms.length ?? 0) > 0).map((figure) => sliderOf(
      figure, WALL_LABELS[figure], WALL_INFO[figure], now[figure], declared[figure],
      (v) => (own) => fitWithWall(own, figure, v, declared[figure]),
    ));
  };

  /** The Insert choice's one slider: a stop per length the part's screw comes in, the folder's marked. */
  const insertSliders = (): SliderCardSlider[] => {
    if (option.insertScrew === undefined || insertLengths.length < 2) return [];
    const declaredMm = declaredInsertLengthOf(option, option.insertScrew);
    const nowMm = fitInsertLengthOf(declaredMm, fit);
    const at = (mm: number): number => {
      const i = insertLengths.findIndex((l) => Math.abs(l - mm) < 1e-6);
      return i < 0 ? 0 : i;
    };
    const now = at(nowMm);
    return [{
      id: INSERT, label: 'Insert Length', info: { title: 'Insert Length', content: INSERT_INFO },
      value: held?.id === INSERT ? held.value : now, min: 0, max: insertLengths.length - 1, step: 1, declared: at(declaredMm), unit: 'mm',
      stops: insertLengths.map((l) => l.toFixed(1)),
      onChange: (v: number) => setHeld({ id: INSERT, value: v }),
      onCommit: (v: number) => {
        setHeld(null);
        const lengthMm = insertLengths[Math.round(v)];
        if (lengthMm !== nowMm) setFit((own) => fitWithInsertLength(own, lengthMm, declaredMm));
      },
    }];
  };

  const sliders = activeId === BOX ? boxSliders() : activeId === WALL ? wallSliders() : activeId === INSERT ? insertSliders() : [];
  const note = activeId === BOX && 'missing' in declaredBox ? `Its box cannot be made: ${declaredBox.missing}.` : null;

  // Fit to Mount moves a board inside the mount it stands in: a part with no board in a mount has nothing to move.
  const fitWhyNot = side === null ? 'A craft\'s part is set in a panel, not in a mount, so there is no mount to fit it in.'
    : pcbBoard ? 'A part on a PCB board stands on its PCB with no mount, so there is nothing to move inside one.'
    : !option.mount || option.glbPath === '' || option.modelFrame === 'mount' || option.socket
      ? 'This part has no board in a mount: it is its own mount (a socket, the keystone) or its model is drawn in its mount\'s own axes, so there is nothing to move inside one.'
      : null;
  const toggleFit = (): void => {
    if (fitting) {
      exitFit();
      return;
    }
    if (side === null || !option.mount) return;
    enterFit({ partId: part.id, side }, { x: option.mount.boardSeatXMm ?? 0, y: option.mount.boardSeatYMm, z: option.mount.boardSeatZMm ?? 0 });
  };
  const fitButton = (
    <ActionButton
      label="Fit to Mount" title="Fit to Mount" text={fitWhyNot ?? FIT_INFO} Icon={Move3d} iconClass="text-glacier"
      hoverClass={`${TONE_HOVER.glacier} hover:text-glacier`} onAct={toggleFit} disabled={fitWhyNot !== null}
      pressed={fitting} pressedClass={`${TONE_SELECTED.glacier} text-pastel`}
    />
  );
  // Save posts the session's figures for this part to its folder; the card says how it went. The session's figures stay:
  // the page holds the catalog it loaded with, so the board keeps drawing at the fitted figures until a reload reads the folder's.
  // The repository version's alone: the site version writes no file, so it draws no Save.
  const save = __LYKILL_SITE__ ? null : async (): Promise<void> => {
    if (!figures || saving) return;
    setSaving(true);
    setSaved(null);
    setSaved(await postPartFit(option.value, figures));
    setSaving(false);
  };
  const fitReadout = fitting && figures && (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1.5 bg-forest/60 border border-glacier/20 rounded-lg p-3 font-mono text-xs">
        {FIT_FIGURES.map(({ axis, label, tone }) => (
          <div key={axis} className="flex items-center justify-between gap-2">
            <span className={`${tone} font-bold`}>{label}</span>
            <span className="text-pastel">{figures[axis].toFixed(DECIMALS)} mm</span>
          </div>
        ))}
      </div>
      {save !== null && (
        <ActionButton
          label={saving ? 'Saving' : 'Save'} title="Save the fit" text={SAVE_INFO} Icon={Save} iconClass="text-sage"
          hoverClass={`${TONE_HOVER.glacier} hover:text-sage`} onAct={() => void save()} disabled={saving}
        />
      )}
      {save !== null && saved && (
        <p className={`text-3xs font-sans leading-relaxed ${saved.ok ? 'text-wool/70' : 'text-coral'}`}>
          {saved.ok ? `Saved to ${saved.path}. The folder's figures are read when the app loads; this session keeps the figures shown.` : `Not saved: ${saved.reason}`}
        </p>
      )}
    </div>
  );

  return (
    <SliderCard
      colorTheme="glacier"
      title="Part fit"
      info={setCutThrough ? { ...INFO, content: `${INFO.content} ${FACEPLATE_INFO}` } : INFO}
      headerAction={fitButton}
      selector={fitting ? undefined : { options, activeId, onSelect: setChosen }}
      sliders={fitting ? [] : sliders}
      toggle={!fitting && activeId === FACEPLATE && setCutThrough ? { label: 'Cut Through', on: cutThrough, onChange: setCutThrough } : undefined}
      onReset={reset}
      resetDisabled={!canReset}
    >
      {fitting ? fitReadout : note && <p className="text-3xs text-wool/70 font-sans leading-relaxed">{note}</p>}
      {setNote}
    </SliderCard>
  );
};

/** The keyboard's selected part as the card's source; null with none selected. */
function useKeyboardFitSource(): PartFitSource | null {
  const { setPartFit, setPartCutThrough, resetPartFit } = useKeyboardStore(useShallow((s) => ({
    setPartFit: s.setPartFit, setPartCutThrough: s.setPartCutThrough, resetPartFit: s.resetPartFit,
  })));
  const selected = useKeyboardStore(selectedPartOf);
  const part = useKeyboardStore((s) => s.parts.find((p) => p.id === selectedPartOf(s)?.id) ?? null);
  const board = useBoardStore((s) => s.activeBoard);
  const boardId = useBoardStore((s) => s.activeBoardId);
  const pcbBoard = useKeyboardStore(selectIsPcbRendered) || (!!boardId && isPcbTierBoard(boardId));
  const side = selected?.side ?? null;
  // A PCB board's MCU on the PCB's top face cuts the faceplate by its box.
  const faceplate = useMemo(() => {
    if (!part || !side || !board || board.id !== boardId || !isPcbTierBoard(boardId) || part.kind !== 'mcu') return false;
    const pose = mcuBayPoseOf(board, board.topology.bodies.includes(side) ? side : 'center', part.type, part);
    return pose !== null && !pose.back;
  }, [board, boardId, part, side]);
  // The figures are the engine shown's and the selected half's, as a seat is written (`partFitScopeOf`): the half's own record, else `both`'s.
  const scope = useKeyboardStore((s) => (part ? partFitScopeOf(s, part.id) : 'both'));
  const engine = useSeatEngine();
  if (!part) return null;
  const fit = fitOfEngine(part.fit, scope, engine);
  const cutThrough = partFlagOf(part.cutThrough, scope);
  return {
    part, fit, cutThrough, side, pcbBoard, wallBoard: true, keyBox: false,
    setFit: (write) => setPartFit(part.id, write(fit)),
    setCutThrough: faceplate ? (on) => setPartCutThrough(part.id, on) : null,
    reset: () => resetPartFit(part.id),
    canReset: fitOverridden(fit) || cutThrough,
    note: null,
  };
}

/** Whether a craft's part `part` is boxed by the same card as `anchor`: every switch is boxed as a key, any other part
 * by its catalog entry (its kind, type and socket). */
const boxedAs = (anchor: SmidPart, part: SmidPart): boolean => (isSmidSwitch(anchor)
  ? isSmidSwitch(part)
  : !isSmidSwitch(part) && part.kind === anchor.kind && part.type === anchor.type && part.socket === anchor.socket);

/** A craft's selection set as the card's source: the anchor's catalog entry and figures shown, set in the panel it
 * stands in, with no PCB and no faceplate cut of a controller, a switch boxed as a key; a slider's edit written to every
 * part of the set boxed as the anchor is, each over its own fit, in one edit, one undo step of the craft's history.
 * The parts boxed otherwise are named on the card and keep their figures. */
function craftFitSource(set: readonly CraftGroupMember[]): PartFitSource | null {
  const anchor = set[0]?.part;
  if (anchor === undefined) return null;
  const written = set.filter((m) => boxedAs(anchor, m.part));
  const ids = written.map((m) => m.part.id);
  const others = set.length - written.length;
  return {
    part: anchor, fit: anchor.fit, cutThrough: false, side: null, pcbBoard: false, wallBoard: false, keyBox: isSmidSwitch(anchor),
    setFit: (write) => fitCraftParts(ids, write),
    setCutThrough: null,
    reset: () => fitCraftParts(ids, () => undefined),
    canReset: written.some((m) => fitOverridden(m.part.fit)),
    note: others === 0 ? null
      : `${others} ${others === 1 ? 'part' : 'parts'} of the selection ${others === 1 ? 'is' : 'are'} boxed otherwise and ${others === 1 ? 'keeps its' : 'keep their'} own figures: these sliders set the ${written.length} boxed as ${craftPartNameOf(anchor)} is. Select ${others === 1 ? 'it' : 'them'} alone to set ${others === 1 ? 'its' : 'theirs'}.`,
  };
}

export const PartFitCard: React.FC = () => {
  const craft = useCraftEditSource();
  const keyboard = useKeyboardFitSource();
  const source = craft ? craftFitSource(craft.group) : keyboard;
  if (!source) return null;
  return <PartFitBody key={source.part.id} source={source} />;
};
