/**
 * Border Sculpting Studio Card: the outline editor, one card for two targets, on the shared slider card
 * (`common/SliderCard`). On the faceplate target (`SwitchPlateSubtab`, "Case Outline Around the Plate") it sets how far
 * the case outline grows around the plate; on the wall-bottom target (`BaseplateSubtab`, "Dimensions") it is the
 * baseplate's size card, framed cobalt there (a system card that groups a solid and the user's own handles). Its features
 * are titled sections:
 * - wall-bottom target only, Baseplate: the Baseplate Thickness slider (every board, welled too)
 * - Viewport Dots (aurora: handles the user drags), an optional set: the switch shows the outline's handles in the
 *   viewport and, on, the Dot Count stands under it
 * - faceplate target only, Screws Clear of the Switches (of the PCB, on a board with one; glacier, the screws are
 *   hardware): how the screws clear the space under the plate (the outline grows, or the wall bumps out at each screw)
 *   with, in Grow Outline, how far the outline grew for the screws (read-only); and the Perimeter Tolerances (sage,
 *   the outline is a solid): the outline's margin from the switch
 *   footprint (the PCB Margin, on a board with a PCB), Wall Thickness and Plate Rim
 * The PCB word appears only on a board with a PCB. The Reset puts the card's settings to their defaults and clears the
 * outline edits on the halves the header names; there is no confirm.
 *
 * The outline sections are a flat board's only: a sculpted board's walls come from the sculpted engine, which takes no
 * dot edits and reads none of these settings, so on a sculpted board the case-outline card is not drawn and the
 * Dimensions card holds the thickness alone.
 *
 * A flat half's outline is derived from the sockets (`viewport/flat/flatOutline`) out of exactly three
 * numbers -- wall thickness, plate rim, PCB margin -- and a user's dot drags are stored as outward offsets
 * from that derivation (`viewport/flat/flatEdits`), so they ride along when any of the three moves. The side
 * is the edit layer's side rule, set by the header's Left Half / Both Halves / Right Half
 * (`activeBorderSide`), not by this card: Left or Right edits that half only; Both writes every dot drag and
 * every screw-hole drag to both halves, mirrored. A one-body board (unibody, gamepad, macropad, one-handed) has one
 * half: its side is Left, and the stored choice is kept for the next split board.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Compass } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { SliderCard, type SliderCardSlider } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders } from '@/components/common/SliderCard.sliders';
import { InfoPopover } from '@/components/common/InfoPopover';
import { TONE_OPTION, TONE_SELECTED } from '@/components/common/toneSteps';
import { plateRimMinFor } from '@/components/viewport/flat/flatPlate/flatPlate.rim';
import { isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { wallThicknessMinFor } from '@/components/viewport/flat/flatEdits/flatEdits.fasteners';
import { PCB_MARGIN_MAX_MM, pcbMarginDefaultFor, pcbMarginMinFor } from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import { boardOutlineGrowthMm, OUTLINE_GROWTH_MAX_MM } from '@/components/viewport/flat/flatEdits/flatEdits.outlineGrowth';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { BASEPLATE_THICKNESS_RANGE_MM } from '@/components/viewport/shell/shellHeadRecess';
import type { ScrewPerimeterMode } from '@/types/keyboardTypes';
import type { BorderSide } from '@/types/keyboardTypes.flatEdits';
import { selectIsPcbBuild } from './attachment/AttachmentCard.keyboard';

interface BorderSculptingCardProps {
  target: 'faceplate' | 'wall_bottom';
}

const SCREW_PERIMETER_OPTIONS: ReadonlyArray<{ mode: ScrewPerimeterMode; label: string }> = [
  { mode: 'grow', label: 'Grow Outline' },
  { mode: 'bump', label: 'Bump at Screws' },
];

const DOTS_INFO = 'The handles on the outline: drag one to move the wall there. Switched on, they show in the viewport.';
const DOT_COUNT_INFO = 'How many handles sit on the outline, evenly spaced. Changing it moves no edit: each drag is stored at its place along the outline, not by dot number.';

/** The words that change with the board: a board with a PCB names it, any other names the switches. */
const WORDS = {
  pcb: {
    clearTitle: 'Screws Clear of the PCB',
    clearInfo: `The screw bosses stand inside the wall and must not cut into the PCB's edge. Grow Outline (default) moves the whole outline out evenly, so the PCB Margin never goes under what the chosen screw needs and the outside walls stay flat. Bump at Screws keeps the margin you set and pushes the wall out in a rounded bump at each screw that needs the room.`,
    marginLabel: 'PCB Margin',
    marginInfo: `Clearance the plate outline keeps from the PCB edge. The PCB contour is pushed out by this plus the wall thickness and unioned into the outline. With Grow Outline its minimum is where every screw boss clears the PCB; it rises with the screw size.`,
  },
  handwired: {
    clearTitle: 'Screws Clear of the Switches',
    clearInfo: `The screw bosses stand inside the wall and must not cut into the space a switch needs under the plate (its socket and pins). Grow Outline (default) moves the whole outline out evenly, so the Outline Margin never goes under what the chosen screw needs and the outside walls stay flat. Bump at Screws keeps the margin you set and pushes the wall out in a rounded bump at each screw that needs the room.`,
    marginLabel: 'Outline Margin',
    marginInfo: `Clearance the plate outline keeps from the switch footprint, the edge of the keys. The footprint is pushed out by this plus the wall thickness and unioned into the outline. With Grow Outline its minimum is where every screw boss clears the switches; it rises with the screw size.`,
  },
} as const;

export const BorderSculptingCard: React.FC<BorderSculptingCardProps> = ({ target }) => {
  const {
    borderEditTarget,
    activeBorderSide,
    borderDotCount,
    setBorderDotCount,
    setWallThicknessMm,
    wallThicknessMm,
    baseplateThicknessMm,
    faceplateScrewSize,
    baseplateScrewSize,
    fastenerMode,
    pcbMountDestination,
    plateRimMm,
    setBorderEditTarget,
    resetBorderContour,
    updateParams,
    startTransaction,
    commitTransaction,
    pcbToleranceMarginMm,
    screwPerimeterMode,
  } = useKeyboardStore(
    useShallow((s) => ({
      borderEditTarget: s.borderEditTarget,
      activeBorderSide: s.activeBorderSide,
      borderDotCount: s.borderDotCount,
      setBorderDotCount: s.setBorderDotCount,
      setWallThicknessMm: s.setWallThicknessMm,
      wallThicknessMm: s.wallThicknessMm,
      baseplateThicknessMm: s.baseplateThicknessMm,
      faceplateScrewSize: s.faceplateScrewSize,
      baseplateScrewSize: s.baseplateScrewSize,
      fastenerMode: s.fastenerMode,
      pcbMountDestination: s.pcbMountDestination,
      plateRimMm: s.plateRimMm,
      setBorderEditTarget: s.setBorderEditTarget,
      resetBorderContour: s.resetBorderContour,
      updateParams: s.updateParams,
      startTransaction: s.startTransaction,
      commitTransaction: s.commitTransaction,
      pcbToleranceMarginMm: s.pcbToleranceMarginMm,
      screwPerimeterMode: s.screwPerimeterMode,
    })),
  );
  // With the outline growing, the PCB Margin's floor is where every screw boss clears the PCB.
  const pcbMarginMinMm = useKeyboardStore((s) => pcbMarginMinFor({ ...s, baseplateFastenerMode: s.fastenerMode }));
  // Its default, the slider's mark: the floor, never under the PCB edge's tolerance (what a new board opens at).
  const pcbMarginDefaultMm = useKeyboardStore((s) => pcbMarginDefaultFor({ ...s, baseplateFastenerMode: s.fastenerMode }));
  // With a thicker plate edge the rim band's floor is the taper's start plus the extra thickness.
  const plateRimMinMm = useKeyboardStore((s) => plateRimMinFor(s));
  // How far the outline grew for the screws, the larger of the two halves' needs.
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  const outlineGrowthMm = useGeometryStore((g) => boardOutlineGrowthMm(g.outlineGrowthNeedLeft, g.outlineGrowthNeedRight, activeBoardId ?? ''));

  const engineBoard = useBoardStore((b) => b.activeBoard);
  const isSculpted = useKeyboardStore((st) => isSculptedEngineBoard(st, engineBoard));
  // The baseplate's thickness a Reset returns to and the slider marks: the case's one default, on both engines.
  const baseplateDefaultMm = INITIAL_KEYBOARD_STATE.baseplateThicknessMm;
  const singleBody = useBoardStore((b) => isSingleBodyBoard(b.activeBoard));
  // The side every write from this card uses: Left on a one-body board, the header's edit scope otherwise.
  const effectiveSide: BorderSide = singleBody ? 'left' : activeBorderSide;
  const isFaceplate = target === 'faceplate';
  const isActive = borderEditTarget === target;

  const handleToggleMode = () => {
    if (isActive) {
      setBorderEditTarget('none');
    } else {
      setBorderEditTarget(target);
      if (isFaceplate) {
        updateParams({ showPlate: true });
      } else {
        updateParams({ showBase: true });
      }
    }
  };

  const isPcb = useKeyboardStore(selectIsPcbBuild);
  const words = isPcb ? WORDS.pcb : WORDS.handwired;

  // The Reset: the card's settings to a new board's, the dot edits cleared on the halves the header names. The dot
  // edits push no step of their own, so the whole runs in one transaction: one undo step, none when nothing changed.
  const handleReset = () => {
    const d = INITIAL_KEYBOARD_STATE;
    startTransaction();
    if (isFaceplate) {
      updateParams({ wallThicknessMm: d.wallThicknessMm, pcbToleranceMarginMm: d.pcbToleranceMarginMm, plateRimMm: d.plateRimMm, screwPerimeterMode: d.screwPerimeterMode });
    } else {
      updateParams({ baseplateThicknessMm: baseplateDefaultMm });
    }
    if (!isSculpted) {
      setBorderDotCount(d.borderDotCount);
      setBorderEditTarget('none');
      resetBorderContour(target, effectiveSide);
    }
    commitTransaction();
  };

  // A sculpted board's walls come from the sculpted engine, which reads none of the outline settings: the case-outline
  // card is not drawn there, and the Dimensions card keeps the baseplate's thickness.
  if (isSculpted && isFaceplate) return null;

  const thicknessSlider: SliderCardSlider = {
    id: 'baseplate-thickness', label: 'Baseplate Thickness', value: baseplateThicknessMm, ...BASEPLATE_THICKNESS_RANGE_MM, decimals: 0,
    declared: baseplateDefaultMm, onChange: (mm) => updateParams({ baseplateThicknessMm: mm }),
  };

  const dotCountSlider: SliderCardSlider = {
    id: 'dot-count', label: 'Dot Count', value: borderDotCount, min: 8, max: 128, step: 1, unit: '', decimals: 0, declared: INITIAL_KEYBOARD_STATE.borderDotCount,
    info: { title: 'Dot Count', content: DOT_COUNT_INFO }, onChange: (val) => setBorderDotCount(Math.round(val)),
  };
  const toleranceSliders: SliderCardSlider[] = [
    {
      id: 'margin', label: words.marginLabel, value: pcbToleranceMarginMm, min: pcbMarginMinMm, max: PCB_MARGIN_MAX_MM, step: 0.5, unit: 'mm', decimals: 1,
      declared: pcbMarginDefaultMm, info: { title: words.marginLabel, content: words.marginInfo }, onChange: (val) => updateParams({ pcbToleranceMarginMm: val }),
    },
    {
      id: 'wall-thickness', label: 'Wall Thickness', value: wallThicknessMm,
      min: wallThicknessMinFor({ faceplateScrewSize, baseplateScrewSize, baseplateFastenerMode: fastenerMode, pcbMountDestination }),
      max: 10.0, step: 0.5, unit: 'mm', decimals: 1, declared: INITIAL_KEYBOARD_STATE.wallThicknessMm,
      onChange: setWallThicknessMm,
    },
    {
      id: 'plate-rim', label: 'Plate Rim', value: plateRimMm, min: plateRimMinMm, max: 12.0, step: 0.5, unit: 'mm', decimals: 1, declared: INITIAL_KEYBOARD_STATE.plateRimMm,
      info: {
        title: 'Plate Rim',
        content: 'Plate left between a switch socket collar and the wall inner face. Raising it pushes the whole outline outward around every socket. Its lowest setting follows the Rim Thickness below: the plate\'s underside slopes down at 45 degrees from 2 mm out of each socket and must be at the full rim thickness before the wall, so the band is at least 2 mm plus the extra thickness (5.0 mm at an 8 mm rim over the 5 mm zone).',
      },
      onChange: (val) => updateParams({ plateRimMm: val }),
    },
  ];

  return (
    <SliderCard
      title={isFaceplate ? 'Case Outline Around the Plate' : 'Dimensions'}
      icon={Compass}
      info={{ content: isFaceplate
        ? 'How the case outline is drawn around the plate: the handles that edit it, how the screws clear the space under the plate, and the three numbers the outline is derived from. The outline is the wall\'s outer face, so it stands the Wall Thickness outside the wall\'s inner face, and the same number closes the gaps between neighbouring sockets. Reset puts them back and clears the outline edits on the halves the header names.'
        : 'The size of the baseplate: its thickness and, on a flat board, the handles that edit its footprint, the foot of the walls. Reset puts them back and clears the footprint edits on the halves the header names.' }}
      colorTheme={isFaceplate ? 'sage' : 'cobalt'}
      onReset={handleReset}
    >
      {!isFaceplate && (
        <SliderCardSection title="Baseplate" colorTheme="sage">
          <SliderCardSliders sliders={[thicknessSlider]} colorTheme="sage" />
        </SliderCardSection>
      )}

      {!isSculpted && (
        <SliderCardSection title="Viewport Dots" info={DOTS_INFO} toggle={{ on: isActive, onChange: handleToggleMode }} colorTheme="aurora">
          <SliderCardSliders sliders={[dotCountSlider]} colorTheme="aurora" />
        </SliderCardSection>
      )}

      {isFaceplate && (
        <>
          <SliderCardSection title={words.clearTitle} info={words.clearInfo} colorTheme="glacier">
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {SCREW_PERIMETER_OPTIONS.map(({ mode, label }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => { if (mode !== screwPerimeterMode) updateParams({ screwPerimeterMode: mode }); }}
                  className={`py-1.5 rounded text-center font-mono transition cursor-pointer bg-forest ${
                    screwPerimeterMode === mode ? `${TONE_SELECTED.glacier} text-glacier font-semibold shadow-sm` : TONE_OPTION.glacier
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {/* The growth for the screws, read-only (derived, never a slider). */}
            {screwPerimeterMode === 'grow' && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-forest border border-glacier/20 text-xs-plus font-mono">
                <span className="text-wool">
                  {outlineGrowthMm > 0 ? `Outline grown ${outlineGrowthMm.toFixed(1)} mm for the screws` : 'Outline not grown'}
                </span>
                <InfoPopover
                  title="Outline Growth for the Screws"
                  content={`Where a screw boss (top or bottom, with the web tying it to the wall) would come near the space a switch needs under the plate (its socket and pins), Grow Outline does not move the screw along the wall: it pushes the whole outline out evenly, by the least amount that clears every screw on both halves (at most ${OUTLINE_GROWTH_MAX_MM} mm), so the wall does not have to rise for it. The amount is worked out from the board and is not a setting. When it changes, your outline edits are re-applied to the new outline.`}
                />
              </div>
            )}
          </SliderCardSection>

          <SliderCardSection title="Perimeter Tolerances" colorTheme="sage">
            <SliderCardSliders sliders={toleranceSliders} colorTheme="sage" />
          </SliderCardSection>
        </>
      )}
    </SliderCard>
  );
};
