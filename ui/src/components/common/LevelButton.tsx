/**
 * The level button: the big block a drill-down tab offers for the next level (Matrix's PCB / Custom / Hand / Flat /
 * Welled, Craft's Panel / Box). An icon over an upper-case name, resting on the tone steps (`toneSteps.ts`: the tone at
 * 70 percent on 2 px, 85 on hover). The tone is the tab's (waters for Matrix and Craft) or the modal the button opens
 * (amethyst for the Hand modal); the icon wears it too.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { TONE_BORDER, TONE_HOVER, TONE_TEXT, type StepTone } from './toneSteps';

interface LevelButtonProps {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  tone?: StepTone;
  testId?: string;
}

export const LevelButton: React.FC<LevelButtonProps> = ({ label, icon: Icon, onClick, tone = 'waters', testId }) => (
  <button
    type="button"
    data-testid={testId}
    onClick={onClick}
    className={`w-full bg-forest ${TONE_BORDER[tone]} ${TONE_HOVER[tone]} text-wool hover:text-pastel font-mono text-xs font-semibold uppercase tracking-wider py-6 px-3 rounded-lg transition flex flex-col items-center justify-center gap-2 cursor-pointer`}
  >
    <Icon className={`w-5 h-5 ${TONE_TEXT[tone]}`} />
    <span>{label}</span>
  </button>
);
