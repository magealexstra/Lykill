/**
 * The header's Support button: a link to the page where the project is supported, opened in a new tab. It stands only
 * in a site build that was given the address (`__LYKILL_SUPPORT_URL__`, `vite.config.ts`); every other build, the
 * repository version above all, has no button and none of this in its bundle. The page asks nothing of the other
 * host: the address is only followed when the visitor presses the button.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { HeartHandshake } from 'lucide-react';
import { TONE_BORDER, TONE_HOVER, TONE_TEXT } from '@/components/common/toneSteps';

const LABEL = 'Support the project';

/** `iconOnly`: the header has no room for the words (`AppHeader`); the link keeps its title and its label. */
export const SupportButton: React.FC<{ iconOnly?: boolean }> = ({ iconOnly = false }) => {
  if (__LYKILL_SUPPORT_URL__ === null) return null;
  return (
    <a
      href={__LYKILL_SUPPORT_URL__}
      target="_blank"
      rel="noopener noreferrer"
      title={`${LABEL}: opens the payment page in a new tab`}
      aria-label={LABEL}
      className={`flex items-center gap-1 px-2 py-1 rounded-lg bg-form ${TONE_BORDER.cobalt} ${TONE_HOVER.cobalt} ${TONE_TEXT.cobalt} text-xs font-mono font-semibold transition shadow-sm whitespace-nowrap`}
    >
      <HeartHandshake className="w-3.5 h-3.5" />
      {!iconOnly && <span className="hidden sm:inline">{LABEL}</span>}
    </a>
  );
};
