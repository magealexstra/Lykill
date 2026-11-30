/**
 * The thickness heat-map legend.
 *
 * The body of the heat-map popout that opens under the viewport header bar
 * (`KeyboardCanvas.hudPopout.tsx` owns the chip, the anchor and the card; this
 * component is content only and positions nothing). Renders:
 * - the thermal scale bar, thin to heavy, its labels at the ramp's stops;
 * - the three threshold callouts: Critical Thin, Optimal Target, Heavy Structural;
 * - the active switch's nominal plate thickness and the sidewall thickness (the shown board's engine's: the welled
 *   engine's own wall, else the flat one's).
 *
 * The scale bar is drawn from the same colour stops the heat-map shader uses
 * (`KeyboardCanvas.colours.ts`), and every thickness shown is built from the thresholds the renderer passes
 * the shader (`heatmapThicknessFor(switchType)`, green at the active switch's plate), so the legend shows
 * what the viewport renders.
 * Every other colour here is a theme token.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { isSculptedEngineBoard } from '../sculpted/sculptedShell/sculptedShell.engine';
import { Gauge, ShieldAlert } from 'lucide-react';
import { InfoPopover } from '../../common/InfoPopover';
import { OverlayCloseButton } from '../../common/OverlayCloseButton';
import {
  HEATMAP_CONTOUR_STEP_MM,
  heatmapAmberMm,
  heatmapBlueMm,
  heatmapThicknessFor,
} from '../materials/ThicknessHeatmapMaterial';
import { THERMAL_LEGEND_GRADIENT } from './KeyboardCanvas.colours';

/** A thickness as the legend prints it: two decimals, a trailing zero dropped (1.2, 1.85, 5.0). */
const mm = (n: number): string => {
  const s = n.toFixed(2);
  return s.endsWith('0') ? s.slice(0, -1) : s;
};

export interface KeyboardCanvasHeatmapLegendProps {
  onClose: () => void;
}

export const KeyboardCanvasHeatmapLegend: React.FC<KeyboardCanvasHeatmapLegendProps> = ({ onClose }) => {
  const switchType = useKeyboardStore((s) => s.switchType);
  // The wall the shown board is built with: the welled engine's own thickness, else the flat engine's.
  const wallThicknessMm = useKeyboardStore(useShallow((s) => ({ flat: s.wallThicknessMm, welled: s.sculptedWallThicknessMm })));
  const engineState = useKeyboardStore(useShallow((s) => ({
    ergonomicMode: s.ergonomicMode, useStandardPcb: s.useStandardPcb, assignmentEditsByBoard: s.assignmentEditsByBoard,
  })));
  const activeBoard = useBoardStore((b) => b.activeBoard);
  const welled = isSculptedEngineBoard(engineState, activeBoard);

  const thickness = heatmapThicknessFor(switchType);
  const { min: THIN_MM, nominal: NOMINAL_MM, max: HEAVY_MM } = thickness;
  const nominalWall = (welled ? wallThicknessMm.welled : wallThicknessMm.flat).toFixed(1);

  return (
    <div className="flex flex-col gap-2.5 text-xs font-mono text-wool">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-glacier/20 pb-2">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-waters" />
          <span className="font-bold tracking-wide text-pastel">Thickness Heat-Map</span>
          <InfoPopover
            title="Thickness Heat-Map"
            content={`Colours the plate, case walls, baseplate and wrist rest by how thick each part is. Red is thin (under ${mm(THIN_MM)} mm), yellow and green are the target range (${mm(THIN_MM)} to ${mm(NOMINAL_MM)} mm), cyan and blue are heavy (over ${mm(HEAVY_MM)} mm). Dark lines mark every ${mm(HEATMAP_CONTOUR_STEP_MM)} mm of thickness.`}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-waters uppercase text-2xs font-bold px-1.5 py-0.5 rounded bg-waters/15 border border-waters/30">
            {mm(HEATMAP_CONTOUR_STEP_MM)}mm Isolines
          </span>
          <OverlayCloseButton onClick={onClose} ariaLabel="Close heat-map legend" />
        </div>
      </div>

      {/* Colour Scale Gradient Bar */}
      <div className="flex flex-col gap-1 pt-1">
        <div
          className="w-full h-3.5 rounded-md border border-glacier/25 shadow-inner"
          style={{ background: THERMAL_LEGEND_GRADIENT }}
        />
        <div className="flex justify-between text-2xs font-semibold px-0.5">
          <span className="text-coral">&lt; {mm(THIN_MM)}mm</span>
          <span className="text-aurora">{mm(heatmapAmberMm(thickness))}mm</span>
          <span className="text-sage">{mm(NOMINAL_MM)}mm</span>
          <span className="text-waters">{mm(HEAVY_MM)}mm</span>
          <span className="text-cobalt">{mm(heatmapBlueMm(thickness))}mm</span>
        </div>
      </div>

      {/* Evaluation Threshold Badges */}
      <div className="grid grid-cols-3 gap-1.5 pt-1 text-2xs">
        <div className="flex flex-col items-center bg-form border border-coral/30 rounded p-1 text-center">
          <span className="text-coral font-bold flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" />
            &lt; {mm(THIN_MM)} mm
          </span>
          <span className="text-wool/70 text-3xs">Critical Thin</span>
        </div>

        <div className="flex flex-col items-center bg-form border border-sage/30 rounded p-1 text-center">
          <span className="text-sage font-bold">{mm(THIN_MM)} - {mm(NOMINAL_MM)} mm</span>
          <span className="text-wool/70 text-3xs">Optimal Target</span>
        </div>

        <div className="flex flex-col items-center bg-form border border-cobalt/30 rounded p-1 text-center">
          <span className="text-cobalt font-bold">&gt; {mm(HEAVY_MM)} mm</span>
          <span className="text-wool/70 text-3xs">Heavy Structural</span>
        </div>
      </div>

      {/* Target Thickness Readings */}
      <div className="flex items-center justify-between text-xs-plus pt-1.5 border-t border-glacier/20">
        <div>
          <span className="text-wool/70">Plate Thickness: </span>
          <span className="font-bold text-waters">{mm(NOMINAL_MM)} mm</span>
        </div>
        <div>
          <span className="text-wool/70">Sidewall: </span>
          <span className="font-bold text-sage">{nominalWall} mm</span>
        </div>
      </div>
    </div>
  );
};
