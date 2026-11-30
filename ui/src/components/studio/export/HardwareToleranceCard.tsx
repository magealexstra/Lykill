/**
 * The Export tab's Calibration Gauge card, on the shared slider card in the Export stage's rust frame; the sections and
 * their controls are the hardware's glacier. Titled sections:
 * the Hardware Calibration Gauge (its button opens the picker of the hardware to print), M3 Insert Length (one slider
 * with a stop at 3.0, 4.0 and 5.0 mm, drawn where the board cuts an M3 insert hole that reads it: `hardwareInUse`), and Adjust Hardware
 * Tolerance, collapsed to its title until its switch is on, which stands a slider under it for each heat-set insert
 * size and each magnet size the board cuts, and the bumpon cut's width and depth where the board has a bumpon
 * (`hardwareTolerance.inUse.ts`), and only those; a board that cuts none
 * of them has no Adjust section. An insert's or a magnet's slider is the signed mm added to the catalog's diameter for
 * its size (the insert's pilot bore, the magnet's seat); the bumpon's two are the cut itself (`bumponDiameterMm`,
 * `bumponDepthMm`, within `BUMPON_CUT_RANGE_MM`), the one figure every bumpon pocket is cut to. Each is a project
 * field read by every case build (and the gauge, for the inserts and magnets); a slider writes on release, so the case
 * rebuilds once per adjustment. The card's Reset puts the sliders shown back to the catalog's numbers. It is where the
 * other tabs' Fine Tune notes point, so it carries no Fine Tune of its own. The buttons are on the tone steps
 * (`common/toneSteps.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Ruler } from 'lucide-react';
import { SliderCard } from '@/components/common/SliderCard';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import {
  BUMPON_CUT_RANGE_MM,
  HARDWARE_TOLERANCE_RANGE_MM,
  M3_INSERT_LENGTHS_MM,
  SCREW_HARDWARE_SPECS,
  magnetJointOf,
  magnetSeatRadiusMm,
  resolveInsertHardware,
  resolveBumponCut,
  resolveMagnetHardware,
} from '@/data/hardwareCatalog';
import { selectIsPcbRendered, useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useCraftStore } from '@/stores/craftStore';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import type { KeyboardState } from '@/types/keyboardTypes';
import type { StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import { TONE_BORDER, TONE_HOVER } from '@/components/common/toneSteps';
import { hardwareInUse } from './hardwareTolerance.inUse';
import { SliderCardSliders, type SliderCardSlider } from '@/components/common/SliderCard.sliders';

// The gauge modal and its geometry build load on the first open of the picker.
const HardwareGaugeModal = React.lazy(() => import('../HardwareGaugeModal').then((m) => ({ default: m.HardwareGaugeModal })));

const CARD_INFO = 'The fit of the hardware your board takes, checked before the case is printed. Build the board, then print the Hardware Calibration Gauge with the insert sizes and magnets it uses and check each fit: an insert should melt in straight and hold, a magnet press in and stay. Where one is loose or tight, switch on Adjust Hardware Tolerance and move its slider: a positive value opens the hole, a negative one closes it. Print the gauge again if needed: it cuts every hole at the tolerances set here, as the case will. The STL export then cuts the case with every tolerance set here. Where the board has bumpons, Bumpon Width and Bumpon Depth size the one pocket every bumpon sits in. Where the board cuts an M3 insert, M3 Insert Length chooses the insert the holes are cut for.';

const GAUGE_INFO = 'A small test print of the hardware you choose, its holes cut at the tolerances set below, as the case will cut them.';

const ADJUST_INFO = 'Each slider widens (positive) or tightens (negative) the hole of the hardware the board cuts, in mm. The numbers in the names are the sizes cut now.';

const LENGTH_INFO = `The length of the M3 heat-set insert the board's holes are cut for: ${M3_INSERT_LENGTHS_MM.map((l) => l.toFixed(1)).join(', ')} mm, the standard ${SCREW_HARDWARE_SPECS.M3.pilotDepth.toFixed(1)} mm marked. Every hole is this length deep and a ${SCREW_HARDWARE_SPECS.M3.meltReservoirDepth.toFixed(1)} mm melt chamber more, blind from the face the insert goes in: the case bosses, a heat insert part's hole, the mount leg's insert. A hole deeper than the material it is cut in opens through it. A part standing on the baseplate (the battery holder) takes its own length on its Part fit card. The gauge cuts the same.`;

/** The bumpon cut's catalog figure: the two sliders' declared values and what Reset returns them to. */
const BUMPON_CUT = resolveBumponCut();

const selectTolerances = (s: KeyboardState) => ({
  parts: s.parts,
  fastenerMode: s.fastenerMode,
  faceplateScrewSize: s.faceplateScrewSize,
  baseplateScrewSize: s.baseplateScrewSize,
  magnetSize: s.magnetSize,
  hiddenFaceplateScrews: s.hiddenFaceplateScrews,
  pcbMountDestination: s.pcbMountDestination,
  switchType: s.switchType,
  flangeEnabled: s.flangeEnabled,
  mountLegEnabled: s.mountLegEnabled,
  mountLegInsert: s.mountLegInsert,
  pcbRendered: selectIsPcbRendered(s),
  hasRubberFeet: s.hasRubberFeet,
  placedFeetLeft: s.placedFeetLeft,
  placedFeetRight: s.placedFeetRight,
  showTentingWedge: s.showTentingWedge,
  wristRestEnabled: s.wristRestEnabled,
  wristRestRubberFeet: s.wristRestRubberFeet,
  insertBoreToleranceMm: s.insertBoreToleranceMm,
  magnetSeatToleranceMm: s.magnetSeatToleranceMm,
  bumponDiameterMm: s.bumponDiameterMm,
  bumponDepthMm: s.bumponDepthMm,
  setInsertBoreTolerance: s.setInsertBoreTolerance,
  setM3InsertLength: s.setM3InsertLength,
  setMagnetSeatTolerance: s.setMagnetSeatTolerance,
  updateParams: s.updateParams,
});

/** A slider's value while it is dragged, by the slider's id: the number moves live, the store is written on release, so
 * the case rebuilds once per adjustment and not at every tick of the drag. */
type Dragged = Readonly<Record<string, number>>;

/** A slider that shows its number live and writes `write` on release. */
const draggedSlider = (
  id: string, value: number, write: (mm: number) => void,
  dragged: Dragged, setDragged: React.Dispatch<React.SetStateAction<Dragged>>,
): Pick<SliderCardSlider, 'id' | 'value' | 'onChange' | 'onCommit'> => ({
  id,
  value: dragged[id] ?? value,
  onChange: (mm) => setDragged((d) => ({ ...d, [id]: mm })),
  onCommit: (mm) => {
    write(mm);
    setDragged((d) => Object.fromEntries(Object.entries(d).filter(([key]) => key !== id)));
  },
});

const toleranceSlider = (
  id: string, label: string, value: number, write: (mm: number) => void,
  dragged: Dragged, setDragged: React.Dispatch<React.SetStateAction<Dragged>>,
): SliderCardSlider => ({
  ...draggedSlider(id, value, write, dragged, setDragged),
  label,
  min: HARDWARE_TOLERANCE_RANGE_MM.min,
  max: HARDWARE_TOLERANCE_RANGE_MM.max,
  step: HARDWARE_TOLERANCE_RANGE_MM.step,
  decimals: 2,
  declared: 0,
  fillOrigin: 'center',
});

/** One of the bumpon cut's two sliders: the cut's own number in mm, its catalog figure declared. */
const bumponSlider = (
  id: string, label: string, value: number, declared: number, range: { min: number; max: number; step: number },
  write: (mm: number) => void, dragged: Dragged, setDragged: React.Dispatch<React.SetStateAction<Dragged>>,
): SliderCardSlider => ({
  ...draggedSlider(id, value, write, dragged, setDragged),
  label, declared, ...range, unit: 'mm', decimals: 1,
});

export const HardwareToleranceCard: React.FC = () => {
  const s = useKeyboardStore(useShallow(selectTolerances));
  const engineBoard = useBoardStore((b) => b.activeBoard);
  const sculpted = useKeyboardStore((st) => isSculptedEngineBoard(st, engineBoard));
  const craft = useCraftStore((c) => c.open?.file ?? null);
  const [gaugeOpen, setGaugeOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [dragged, setDragged] = useState<Dragged>({});

  const inUse = hardwareInUse(s, { sculpted, pcbRendered: s.pcbRendered }, craft);
  const boreOf = (size: StandoffScrewSize) => s.insertBoreToleranceMm?.[size] ?? 0;
  const seatOf = (size: keyof NonNullable<KeyboardState['magnetSeatToleranceMm']>) => s.magnetSeatToleranceMm?.[size] ?? 0;
  const bumponWidthMm = s.bumponDiameterMm ?? BUMPON_CUT.widthMm;
  const bumponDepthMm = s.bumponDepthMm ?? BUMPON_CUT.depthMm;

  const sliders: SliderCardSlider[] = [
    ...inUse.inserts.map(({ size }) => {
      const bore = resolveInsertHardware(size, s.insertBoreToleranceMm).pilotDiameter;
      return toleranceSlider(`insert:${size}`, `${size} Insert Bore (${bore.toFixed(2)} mm)`, boreOf(size),
        (mm) => s.setInsertBoreTolerance(size, mm), dragged, setDragged);
    }),
    ...inUse.magnets.map((size) => {
      const spec = resolveMagnetHardware(size);
      const seat = 2 * magnetSeatRadiusMm(magnetJointOf(spec, s.magnetSeatToleranceMm));
      return toleranceSlider(`magnet:${size}`, `${size} Magnet Seat (${seat.toFixed(2)} mm)`, seatOf(size),
        (mm) => s.setMagnetSeatTolerance(size, mm), dragged, setDragged);
    }),
    ...(inUse.bumpons ? [
      bumponSlider('bumpon:width', 'Bumpon Width', bumponWidthMm, BUMPON_CUT.widthMm, BUMPON_CUT_RANGE_MM.widthMm,
        (mm) => s.updateParams({ bumponDiameterMm: mm }), dragged, setDragged),
      bumponSlider('bumpon:depth', 'Bumpon Depth', bumponDepthMm, BUMPON_CUT.depthMm, BUMPON_CUT_RANGE_MM.depthMm,
        (mm) => s.updateParams({ bumponDepthMm: mm }), dragged, setDragged),
    ] : []),
  ];

  // The M3 insert length: one stop per length, the standard marked; the stored length is a stop's index while it is dragged.
  const stopOf = (lengthMm: number): number => M3_INSERT_LENGTHS_MM.findIndex((l) => l === lengthMm);
  const standardStop = stopOf(SCREW_HARDWARE_SPECS.M3.pilotDepth);
  const lengthStop = stopOf(resolveInsertHardware('M3', s.insertBoreToleranceMm).pilotDepth);
  const lengthSliders: SliderCardSlider[] = inUse.m3Length ? [{
    ...draggedSlider('insert:m3Length', lengthStop, (stop) => s.setM3InsertLength(M3_INSERT_LENGTHS_MM[Math.round(stop)]), dragged, setDragged),
    label: 'M3 Insert Length', info: { title: 'M3 Insert Length', content: LENGTH_INFO },
    min: 0, max: M3_INSERT_LENGTHS_MM.length - 1, step: 1, declared: standardStop, unit: 'mm',
    stops: M3_INSERT_LENGTHS_MM.map((l) => l.toFixed(1)),
  }] : [];

  const shownSet = (inUse.m3Length && s.insertBoreToleranceMm?.m3InsertLengthMm !== undefined)
    || inUse.inserts.some(({ size }) => boreOf(size) !== 0) || inUse.magnets.some((size) => seatOf(size) !== 0)
    || (inUse.bumpons && (bumponWidthMm !== BUMPON_CUT.widthMm || bumponDepthMm !== BUMPON_CUT.depthMm));
  const reset = (): void => {
    const bores = { ...s.insertBoreToleranceMm };
    const seats = { ...s.magnetSeatToleranceMm };
    for (const { size } of inUse.inserts) delete bores[size];
    if (inUse.m3Length) delete bores.m3InsertLengthMm;
    for (const size of inUse.magnets) delete seats[size];
    s.updateParams({
      insertBoreToleranceMm: bores, magnetSeatToleranceMm: seats,
      ...(inUse.bumpons ? { bumponDiameterMm: BUMPON_CUT.widthMm, bumponDepthMm: BUMPON_CUT.depthMm } : {}),
    });
  };

  return (
    <>
      <SliderCard
        title="Calibration Gauge"
        icon={Ruler}
        info={{ title: 'Hardware Calibration Gauge', content: CARD_INFO }}
        colorTheme="rust"
        onReset={reset}
        resetDisabled={!shownSet}
      >
        <SliderCardSection title="Hardware Calibration Gauge" info={GAUGE_INFO} colorTheme="glacier">
          <button
            type="button"
            onClick={() => setGaugeOpen(true)}
            className={`w-full py-2 px-3 rounded-lg bg-forest font-mono text-xs transition cursor-pointer ${TONE_BORDER.glacier} ${TONE_HOVER.glacier} text-wool hover:text-pastel`}
          >
            Open Gauge Picker
          </button>
        </SliderCardSection>
        {lengthSliders.length > 0 && (
          <SliderCardSection title="M3 Insert Length" info={LENGTH_INFO} colorTheme="glacier">
            <SliderCardSliders sliders={lengthSliders} colorTheme="glacier" />
          </SliderCardSection>
        )}
        {sliders.length > 0 && (
          <SliderCardSection title="Adjust Hardware Tolerance" info={ADJUST_INFO} toggle={{ on: adjustOpen, onChange: setAdjustOpen }} colorTheme="glacier">
            <SliderCardSliders sliders={sliders} colorTheme="glacier" />
          </SliderCardSection>
        )}
      </SliderCard>
      {gaugeOpen && (
        <React.Suspense fallback={null}>
          <HardwareGaugeModal onClose={() => setGaugeOpen(false)} />
        </React.Suspense>
      )}
    </>
  );
};
