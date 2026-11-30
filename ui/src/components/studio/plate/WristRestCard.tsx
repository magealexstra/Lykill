/**
 * WristRestCard -- the Plate tab's Wrist Rest card on the shared slider card (`common/SliderCard`): a loose rest in
 * front of each half, built from the case's front edge toward you and standing on bumpons. The rest is an optional set:
 * the header's switch turns it on, and off the card is its header alone. The Fine Tune section's info says where the fit of
 * the bumpon pockets is set (the Export tab). Its features are titled sections:
 * - Rests: on a one-body board only, One Rest or Two Rests, a mirrored pair
 * - Size: the overall width, the depth and the front height, the top's datum at your edge
 * - Slope, Wave and Cup: the three profiles of the top, each an optional set with its own switch, any combination on;
 *   one that is off is collapsed into its title. None on is a flat top at the front height.
 * - Vault: an optional set, a half-ellipse cut from the underside so the rest prints hollow; its Width and Height are
 *   shares of the largest the rest allows (the skin never under 4 mm, the wall derived from the bumpon pocket), the mm
 *   read beside each (`viewport/CaseMeshRenderer/WristRestVault`), so the cut follows every change of the rest
 * - Weight Bars: an optional pair, two closed bars along the depth in the rest's end walls for weights dropped in at a
 *   print pause; the Width a share of the largest the vault's state allows, the mm read beside it
 *   (`viewport/CaseMeshRenderer/WristRestWeights`); the export names the pause height
 * - Edge Treatment: Square, Chamfer or Fillet in the title row, and under a chamfer or fillet its size
 * - Bumpons: the switch for the pockets in the underside the rest stands on (hardware, glacier; the rest is sage)
 * The Reset puts every control back to its declared value, the switch included. The rest's texture is the Material and
 * Finish card (`common/MaterialFinishCard`) under it, drawn while the rest is on, with a Reset of its own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Hand } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { caseFrontHeightMm, useGeometryStore } from '@/stores/geometryStore';
import { useBoardStore } from '@/stores/boardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { SliderCard, type SliderCardSlider } from '@/components/common/SliderCard';
import { SliderCardFineTune } from '@/components/common/SliderCard.fineTune';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders } from '@/components/common/SliderCard.sliders';
import { MaterialFinishCard } from '@/components/common/MaterialFinishCard';
import { useWristRestVaultFigures } from '@/components/viewport/CaseMeshRenderer/WristRestVault';
import { useWristRestWeightFigures } from '@/components/viewport/CaseMeshRenderer/WristRestWeights';
import { REST_EDGES } from './types';

const CARD_INFO =
  'A loose rest in front of each half, built from the case\'s front edge toward you and standing on bumpons. Its size, the profile of its top, its edge and the pockets for its bumpons. Reset puts every control back, the switch included.';
const FINE_TUNE = 'The bumpon pockets in the rest\'s underside are cut at the size set on the Export tab, under Adjust Hardware Tolerance.';

const RESTS_INFO =
  'A one-body board builds one rest, centred on the case, or two: a mirrored pair, one under each hand, each starting centred under its own half of the case. The pair share one pose, the second mirrored, so sliding one along the front moves them apart or together. Two rests that overlap in plan are each drawn in the fault colour and named in the collisions bar.';
const REST_COUNTS = [
  { id: 'one', label: 'One Rest' },
  { id: 'two', label: 'Two Rests' },
] as const;

const SLOPE_INFO = 'The top rises from the front height to the Rear Height at the rest\'s depth, a straight slope.';
const WAVE_INFO = 'The front of the top rolls down toward the desk in a waterfall curve, so the heel of the palm rests on a rounded lip.';
const CUP_INFO = 'A hollow pressed into the top, where the heel of the palm sinks in.';
const VAULT_INFO =
  'Hollows the underside with a half-ellipse arch across the depth, open at the bottom, so the rest prints with less plastic and no supports. Width and Height are shares of the largest arch the rest allows: the skin over it is never under 4 mm, and the wall round it is as wide as a bumpon pocket and a little more, so the pockets stay in solid plastic. The millimetres beside each slider follow the rest as you change it.';
const VAULT_WIDTH_INFO = 'How much of the depth between the walls the arch spans, front to back. 100% is the whole span the walls leave.';
const VAULT_HEIGHT_INFO = 'How high the arch rises, as a share of the room under the lowest point of the top less the 4 mm skin. 100% is that whole room.';

/** A vault slider's reading: the share and the millimetres it gives on the rest as it stands. */
const formatVault = (mm: number | undefined) => (pct: number): string => (mm === undefined ? `${pct}%` : `${pct}% (${mm.toFixed(1)} mm)`);
const WEIGHTS_INFO =
  'Two closed bars along the depth inside the rest, one in each end wall, for weights dropped in at a print pause: the printer stops at the pause height, you drop weights into each, and the print goes on and closes them. Each bar is as tall as the rest allows there, between a floor over the bumpon pocket and the 4 mm skin under the top, with a flat roof on 45 degree shoulders; an end wall too low for one gets none and the collisions bar names it. The export names the pause height.';
const WEIGHTS_DIAMETER_INFO = 'The width of each bar, as a share of the largest the vault\'s state allows: the width of a bumpon pocket with the vault on, 25 mm with it off. The millimetres beside the slider follow.';
const BUMPONS_INFO = 'Pockets in the underside of the rest for the bumpons it stands on. Off leaves the underside flat.';

/** How the cup's offset reads: its side and its distance from the middle. */
const formatOffset = (mm: number): string => (mm === 0 ? '0' : mm < 0 ? `L+${Math.abs(mm)}` : `R+${Math.abs(mm)}`);

export const WristRestCard: React.FC = () => {
  const {
    wristRestEnabled, toggleWristRestEnabled, wristRestDepthMm, wristRestWidthMm, wristRestFrontHeightMm, wristRestRearHeightMm,
    wristRestSlopeEnabled, wristRestWaveEnabled, wristRestCupEnabled, wristRestCupDepthMm, wristRestCupWidthMm, wristRestCupOffsetMm,
    wristRestCrestHeightMm, wristRestWaterfallStartPercent, wristRestRubberFeet, wristRestEdgeStyle, wristRestEdgeRadiusMm, wristRestMaterial,
    wristRestVaultEnabled, wristRestVaultWidthPct, wristRestVaultHeightPct, wristRestWeightsEnabled, wristRestWeightsDiameterPct, updateParams,
  } = useKeyboardStore(
    useShallow((s) => ({
      wristRestEnabled: s.wristRestEnabled,
      toggleWristRestEnabled: s.toggleWristRestEnabled,
      wristRestDepthMm: s.wristRestDepthMm,
      wristRestWidthMm: s.wristRestWidthMm,
      wristRestFrontHeightMm: s.wristRestFrontHeightMm,
      wristRestRearHeightMm: s.wristRestRearHeightMm,
      wristRestSlopeEnabled: s.wristRestSlopeEnabled,
      wristRestWaveEnabled: s.wristRestWaveEnabled,
      wristRestCupEnabled: s.wristRestCupEnabled,
      wristRestCupDepthMm: s.wristRestCupDepthMm,
      wristRestCupWidthMm: s.wristRestCupWidthMm,
      wristRestCupOffsetMm: s.wristRestCupOffsetMm,
      wristRestCrestHeightMm: s.wristRestCrestHeightMm,
      wristRestWaterfallStartPercent: s.wristRestWaterfallStartPercent,
      wristRestRubberFeet: s.wristRestRubberFeet,
      wristRestEdgeStyle: s.wristRestEdgeStyle,
      wristRestEdgeRadiusMm: s.wristRestEdgeRadiusMm,
      wristRestMaterial: s.wristRestMaterial,
      wristRestVaultEnabled: s.wristRestVaultEnabled,
      wristRestVaultWidthPct: s.wristRestVaultWidthPct,
      wristRestVaultHeightPct: s.wristRestVaultHeightPct,
      wristRestWeightsEnabled: s.wristRestWeightsEnabled,
      wristRestWeightsDiameterPct: s.wristRestWeightsDiameterPct,
      updateParams: s.updateParams,
    })),
  );
  const wristRestTwoRests = useKeyboardStore((s) => s.wristRestTwoRests);
  const oneBody = useBoardStore((s) => s.activeBoard?.topology.bodies.length === 1);
  const d = INITIAL_KEYBOARD_STATE;
  // The case's front height the Rear Height follows while no figure is set; the Front Height is shown where the case
  // has handed none (the rest then names it in the bar).
  const caseFrontMm = useGeometryStore(caseFrontHeightMm);
  const followedMm = caseFrontMm ?? wristRestFrontHeightMm;

  const reset = (): void => {
    updateParams({
      wristRestEnabled: d.wristRestEnabled,
      wristRestDepthMm: d.wristRestDepthMm,
      wristRestWidthMm: d.wristRestWidthMm,
      wristRestFrontHeightMm: d.wristRestFrontHeightMm,
      wristRestRearHeightMm: undefined,
      wristRestSlopeEnabled: d.wristRestSlopeEnabled,
      wristRestWaveEnabled: d.wristRestWaveEnabled,
      wristRestCupEnabled: d.wristRestCupEnabled,
      wristRestCupDepthMm: d.wristRestCupDepthMm,
      wristRestCupWidthMm: d.wristRestCupWidthMm,
      wristRestCupOffsetMm: d.wristRestCupOffsetMm,
      wristRestCrestHeightMm: d.wristRestCrestHeightMm,
      wristRestWaterfallStartPercent: d.wristRestWaterfallStartPercent,
      wristRestRubberFeet: d.wristRestRubberFeet,
      wristRestEdgeStyle: d.wristRestEdgeStyle,
      wristRestEdgeRadiusMm: d.wristRestEdgeRadiusMm,
      wristRestVaultEnabled: d.wristRestVaultEnabled,
      wristRestVaultWidthPct: d.wristRestVaultWidthPct,
      wristRestVaultHeightPct: d.wristRestVaultHeightPct,
      wristRestWeightsEnabled: d.wristRestWeightsEnabled,
      wristRestWeightsDiameterPct: d.wristRestWeightsDiameterPct,
      wristRestTwoRests: undefined,
    });
  };

  const sizeSliders: SliderCardSlider[] = [
    { id: 'width', label: 'Overall Width', value: wristRestWidthMm, min: 40, max: 200, step: 1, decimals: 0, declared: d.wristRestWidthMm, onChange: (mm) => updateParams({ wristRestWidthMm: mm }) },
    { id: 'depth', label: 'Rest Depth', value: wristRestDepthMm, min: 50, max: 120, step: 1, decimals: 0, declared: d.wristRestDepthMm, onChange: (mm) => updateParams({ wristRestDepthMm: mm }) },
    {
      id: 'front', label: 'Front Height', value: wristRestFrontHeightMm, min: 5, max: 100, step: 0.5, decimals: 1, declared: d.wristRestFrontHeightMm,
      onChange: (mm) => updateParams({ wristRestFrontHeightMm: mm }),
    },
  ];

  const slopeSliders: SliderCardSlider[] = [
    {
      id: 'rear', label: 'Rear Height', value: wristRestRearHeightMm ?? followedMm, min: 5, max: 100, step: 0.5, decimals: 1, declared: followedMm,
      info: { title: 'Rear Height', content: 'The height the top rises to at the rest\'s depth from your edge, above the desk. Until you set one, it is the height of the case\'s front wall and follows it; Reset returns it there.' },
      onChange: (mm) => updateParams({ wristRestRearHeightMm: Math.abs(mm - followedMm) < 0.0001 ? undefined : mm }),
    },
  ];

  const waveSliders: SliderCardSlider[] = [
    {
      id: 'curve', label: 'Crest Height', value: wristRestCrestHeightMm, min: 0, max: 30, step: 0.5, decimals: 1, declared: d.wristRestCrestHeightMm,
      info: { title: 'Crest Height', content: 'How far the crest of the waterfall\'s roll stands over the plain top, whatever the rest\'s depth. The crest stands a third of the roll\'s length in from your edge; 0 is no roll, so the heel of the palm rests on the plain top.' },
      onChange: (mm) => updateParams({ wristRestCrestHeightMm: mm }),
    },
    {
      id: 'start', label: 'Start Percent', value: wristRestWaterfallStartPercent, min: 0, max: 75, step: 1, unit: '%', decimals: 0, declared: d.wristRestWaterfallStartPercent,
      info: { title: 'Start Percent', content: 'Where the waterfall curve begins, as a share of the rest\'s depth measured from the front. 0 curves the whole rest; larger values leave the rear part as a flat slope and curve only the front.' },
      onChange: (pct) => updateParams({ wristRestWaterfallStartPercent: pct }),
    },
  ];

  const cupSliders: SliderCardSlider[] = [
    { id: 'cup-depth', label: 'Cup Depth', value: wristRestCupDepthMm, min: 0, max: 20, step: 1, decimals: 0, declared: d.wristRestCupDepthMm, onChange: (mm) => updateParams({ wristRestCupDepthMm: mm }) },
    { id: 'cup-width', label: 'Cup Width', value: wristRestCupWidthMm, min: 30, max: wristRestWidthMm, step: 1, decimals: 0, declared: d.wristRestCupWidthMm, onChange: (mm) => updateParams({ wristRestCupWidthMm: mm }) },
    {
      id: 'cup-offset', label: 'Cup Offset', value: wristRestCupOffsetMm, min: -50, max: 50, step: 1, unit: '', decimals: 0, declared: d.wristRestCupOffsetMm, fillOrigin: 'center',
      format: formatOffset, onChange: (mm) => updateParams({ wristRestCupOffsetMm: mm }),
    },
  ];

  // The figures the shown rest gives the two shares: the left half's, else the right's, none before a rest is built.
  const figuresLeft = useWristRestVaultFigures('left');
  const figuresRight = useWristRestVaultFigures('right');
  const figures = figuresLeft ?? figuresRight;
  const vaultSliders: SliderCardSlider[] = [
    {
      id: 'vault-width', label: 'Width', value: wristRestVaultWidthPct, min: 0, max: 100, step: 1, unit: '', decimals: 0, declared: d.wristRestVaultWidthPct,
      info: { title: 'Width', content: VAULT_WIDTH_INFO }, format: formatVault(figures?.widthMm), onChange: (pct) => updateParams({ wristRestVaultWidthPct: pct }),
    },
    {
      id: 'vault-height', label: 'Height', value: wristRestVaultHeightPct, min: 0, max: 100, step: 1, unit: '', decimals: 0, declared: d.wristRestVaultHeightPct,
      info: { title: 'Height', content: VAULT_HEIGHT_INFO }, format: formatVault(figures?.heightMm), onChange: (pct) => updateParams({ wristRestVaultHeightPct: pct }),
    },
  ];

  const weightsLeft = useWristRestWeightFigures('left');
  const weightsRight = useWristRestWeightFigures('right');
  const weights = weightsLeft ?? weightsRight;
  const weightsSliders: SliderCardSlider[] = [
    {
      id: 'weights-diameter', label: 'Width', value: wristRestWeightsDiameterPct, min: 0, max: 100, step: 1, unit: '', decimals: 0, declared: d.wristRestWeightsDiameterPct,
      info: { title: 'Width', content: WEIGHTS_DIAMETER_INFO }, format: formatVault(weights?.diameterMm), onChange: (pct) => updateParams({ wristRestWeightsDiameterPct: pct }),
    },
  ];

  const radiusSlider: SliderCardSlider = {
    id: 'edge-radius', label: 'Edge Radius', value: wristRestEdgeRadiusMm, min: 1, max: 10, step: 0.5, decimals: 1, declared: d.wristRestEdgeRadiusMm,
    onChange: (mm) => updateParams({ wristRestEdgeRadiusMm: mm }),
  };

  const pickEdge = (id: string): void => {
    const option = REST_EDGES.find((o) => o.id === id);
    if (option) updateParams({ wristRestEdgeStyle: option.id });
  };

  // A one-body board builds one rest or a pair; the second rest's selection goes with it when the pair is switched off.
  const pickRests = (id: string): void => {
    if (id === 'one' && useKeyboardStore.getState().selectedWristRest === 'right') useKeyboardStore.getState().selectWristRest(null);
    updateParams({ wristRestTwoRests: id === 'two' });
  };

  return (
    <>
      <SliderCard
        title="Wrist Rest"
        icon={Hand}
        info={{ content: CARD_INFO }}
        colorTheme="sage"
        activate={{ on: wristRestEnabled, onChange: () => toggleWristRestEnabled() }}
        onReset={reset}
      >
        {oneBody && (
          <SliderCardSection
            title="Rests"
            info={RESTS_INFO}
            choice={{ options: REST_COUNTS, value: wristRestTwoRests === true ? 'two' : 'one', onSelect: pickRests }}
            colorTheme="sage"
          />
        )}

        <SliderCardSection title="Size" colorTheme="sage">
          <SliderCardSliders sliders={sizeSliders} colorTheme="sage" />
        </SliderCardSection>

        <SliderCardSection
          title="Slope"
          info={SLOPE_INFO}
          toggle={{ on: wristRestSlopeEnabled, onChange: (on) => updateParams({ wristRestSlopeEnabled: on }) }}
          colorTheme="sage"
        >
          <SliderCardSliders sliders={slopeSliders} colorTheme="sage" />
        </SliderCardSection>

        <SliderCardSection
          title="Wave"
          info={WAVE_INFO}
          toggle={{ on: wristRestWaveEnabled, onChange: (on) => updateParams({ wristRestWaveEnabled: on }) }}
          colorTheme="sage"
        >
          <SliderCardSliders sliders={waveSliders} colorTheme="sage" />
        </SliderCardSection>

        <SliderCardSection
          title="Cup"
          info={CUP_INFO}
          toggle={{ on: wristRestCupEnabled, onChange: (on) => updateParams({ wristRestCupEnabled: on }) }}
          colorTheme="sage"
        >
          <SliderCardSliders sliders={cupSliders} colorTheme="sage" />
        </SliderCardSection>

        <SliderCardSection
          title="Vault"
          info={VAULT_INFO}
          toggle={{ on: wristRestVaultEnabled, onChange: (on) => updateParams({ wristRestVaultEnabled: on }) }}
          colorTheme="sage"
        >
          <SliderCardSliders sliders={vaultSliders} colorTheme="sage" />
        </SliderCardSection>

        <SliderCardSection
          title="Weight Bars"
          info={WEIGHTS_INFO}
          toggle={{ on: wristRestWeightsEnabled, onChange: (on) => updateParams({ wristRestWeightsEnabled: on }) }}
          colorTheme="sage"
        >
          <SliderCardSliders sliders={weightsSliders} colorTheme="sage" />
        </SliderCardSection>

        <SliderCardSection
          title="Edge Treatment"
          choice={{ options: REST_EDGES, value: wristRestEdgeStyle, onSelect: pickEdge }}
          colorTheme="sage"
        >
          {wristRestEdgeStyle !== 'none' && <SliderCardSliders sliders={[radiusSlider]} colorTheme="sage" />}
        </SliderCardSection>

        <SliderCardSection
          title="Bumpons"
          info={BUMPONS_INFO}
          toggle={{ on: wristRestRubberFeet, onChange: (on) => updateParams({ wristRestRubberFeet: on }) }}
          colorTheme="glacier"
        />

        <SliderCardFineTune colorTheme="glacier" note={FINE_TUNE} />
      </SliderCard>
      {wristRestEnabled && (
        <MaterialFinishCard
          value={wristRestMaterial}
          onPick={(id) => updateParams({ wristRestMaterial: id })}
          onReset={() => updateParams({ wristRestMaterial: d.wristRestMaterial })}
        />
      )}
    </>
  );
};
