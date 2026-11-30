/**
 * SliderCard.sliders -- the sliders of a card or of one of its sections: the slider a caller describes
 * (`SliderCardSlider`) and the group box that draws a list of them on `ParamSliderWidget`, each with its range and its
 * declared value (the track's marker, the value a drag snaps to and the one a Reset returns it to).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { ParamSliderWidget, type SliderColorTheme } from './ParamSliderWidget';
import { THEME_CLASSES } from './SliderCard.theme';

export interface SliderCardSlider {
  /** The slider's key among its siblings. */
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  /** The declared value: the track's marker, the value a drag snaps to, what Reset returns the field to. */
  declared: number;
  info?: { title: string; content: string };
  /** Where the track's infill starts (`ParamSliderWidget.fillOrigin`): the middle for a signed value. */
  fillOrigin?: 'left' | 'center';
  /** A value that is a place in a list of names (a hardware size): min 0, max the last stop, step 1, `declared` the
   * default's place; the slider reads and takes the stops' names (`ParamSliderWidget.stops`). */
  stops?: readonly string[];
  /** How the number reads (`ParamSliderWidget.formatValue`): a signed value that names its sides. */
  format?: (value: number) => string;
  onChange: (value: number) => void;
  /** The edit's end (`ParamSliderWidget.onCommit`): for a slider that shows its number live and writes on release. */
  onCommit?: (value: number) => void;
}

/** A list of sliders in a group box; nothing drawn for an empty list. */
export const SliderCardSliders: React.FC<{ sliders: readonly SliderCardSlider[]; colorTheme: SliderColorTheme }> = ({ sliders, colorTheme }) => {
  if (sliders.length === 0) return null;
  return (
    <div className={`bg-forest/60 border ${THEME_CLASSES[colorTheme].group} rounded-lg p-3 space-y-2`}>
      {sliders.map((slider) => (
        <ParamSliderWidget
          key={slider.id}
          label={slider.label}
          value={slider.value}
          min={slider.min}
          max={slider.max}
          step={slider.step}
          unit={slider.unit ?? (slider.stops ? '' : 'mm')}
          decimals={slider.decimals}
          nominalDefault={slider.declared}
          colorTheme={colorTheme}
          fillOrigin={slider.fillOrigin}
          infoPopover={slider.info}
          stops={slider.stops}
          formatValue={slider.format}
          onChange={slider.onChange}
          onCommit={slider.onCommit}
        />
      ))}
    </div>
  );
};
