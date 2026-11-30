/**
 * SliderCard.fineTune -- the Fine Tune section every slider card carries, the one seam for all of them. It is a titled
 * section of the card (`SliderCard.section.tsx`) in the card's own tone, and comes in two forms:
 * - TABS: the card has offsets to fine-tune. The section's own switch (off at first; the choice lives in the component
 *   while the card is on screen, never saved) unfolds the offsets under the title: a tab per group (one tab draws no
 *   tab bar), each tab a small Reset beside its title and its info, then full-width centre-filled offset sliders, each
 *   with its default marker and snap and its own info popover.
 * - NOTE: the card's hardware has a fit to adjust but nothing of its own to fine-tune. The section is its title and an
 *   info popover that says where the fit is set; it has no switch, since nothing unfolds.
 * The tabs and sliders are data; the section reads and writes nothing itself.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { InfoPopover } from './InfoPopover';
import type { SliderColorTheme } from './ParamSliderWidget';
import { SliderCardChoice, SliderCardSection } from './SliderCard.section';
import { SliderCardSliders, type SliderCardSlider } from './SliderCard.sliders';
import { THEME_CLASSES } from './SliderCard.theme';
import { TONE_HOVER } from './toneSteps';

const SECTION_TITLE = 'Fine Tune';

/** One tab of the unfolded section: the offsets of one group. */
export interface FineTuneTabSpec {
  /** Stable key. */
  id: string;
  /** The tab's label, e.g. `Pinky bar`. */
  label: string;
  /** The tab's own info popover text, beside its title. */
  info: string;
  /** Offset sliders; each one's `declared` is the default (0 for an offset). */
  sliders: readonly SliderCardSlider[];
  /** The tab's Reset: returns this tab's sliders to their defaults. */
  onReset: () => void;
}

interface FineTuneTabsProps {
  tabs: readonly FineTuneTabSpec[];
  colorTheme: SliderColorTheme;
}

/** The unfolded tabs: the tab bar (with more than one), the active tab's title row and its sliders. */
const FineTuneTabs: React.FC<FineTuneTabsProps> = ({ tabs, colorTheme }) => {
  const [tabId, setTabId] = useState<string>(tabs[0]?.id ?? '');
  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  if (!tab) return null;
  return (
    <>
      {tabs.length > 1 && (
        <SliderCardChoice title={SECTION_TITLE} options={tabs} value={tab.id} onSelect={setTabId} colorTheme={colorTheme} />
      )}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-wool font-mono uppercase tracking-wider text-2xs font-semibold">
          <span>{tab.label}</span>
          <InfoPopover title={tab.label} content={tab.info} />
        </div>
        <button
          type="button"
          onClick={tab.onReset}
          aria-label={`Reset ${tab.label} Fine Tune`}
          className={`flex items-center gap-1 px-2 py-0.5 rounded-md bg-forest border border-glacier/20 text-wool ${THEME_CLASSES[colorTheme].resetHover} ${TONE_HOVER[colorTheme]} font-mono text-2xs normal-case tracking-normal transition cursor-pointer`}
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>
      <SliderCardSliders key={tab.id} sliders={tab.sliders.map((s) => ({ ...s, fillOrigin: 'center' as const }))} colorTheme={colorTheme} />
    </>
  );
};

interface SliderCardFineTuneProps {
  colorTheme: SliderColorTheme;
  /** The offsets to unfold, one tab per group. */
  tabs?: readonly FineTuneTabSpec[];
  /** Without tabs: what the section's info popover says, where the card's fit is set. */
  note?: string;
}

export const SliderCardFineTune: React.FC<SliderCardFineTuneProps> = ({ colorTheme, tabs, note }) => {
  const [on, setOn] = useState(false);
  if (!tabs || tabs.length === 0) return <SliderCardSection title={SECTION_TITLE} info={note} colorTheme={colorTheme} />;
  return (
    <SliderCardSection title={SECTION_TITLE} toggle={{ on, onChange: setOn }} colorTheme={colorTheme}>
      <FineTuneTabs tabs={tabs} colorTheme={colorTheme} />
    </SliderCardSection>
  );
};
