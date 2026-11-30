/**
 * ExportScopeCard -- the Export tab's Export Scope card: the halves the outputs are built for, as the Matrix tab's
 * Left / Both / Right selector sets them. A readout, so the card has nothing to reset. The icon and the readout wear
 * the system cobalt (which halves are in play), inside the card's rust frame.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Compass, type LucideProps } from 'lucide-react';
import { SliderCard } from '@/components/common/SliderCard';
import { THEME_CLASSES } from '@/components/common/SliderCard.theme';

const CARD_INFO = 'Production outputs are built for the halves in play, set by the Left / Both / Right selector on the Matrix tab. A half that is out is not exported.';

/** The card's compass in cobalt: the card draws its icon in the title's tone, so the icon sets its own colour. */
const ScopeIcon = React.forwardRef<SVGSVGElement, LucideProps>(({ className, ...rest }, ref) => (
  <Compass ref={ref} className={`${className ?? ''} text-cobalt`} {...rest} />
));
ScopeIcon.displayName = 'ScopeIcon';

export const ExportScopeCard: React.FC<{ scopeLabel: string }> = ({ scopeLabel }) => (
  <SliderCard title="Export Scope" icon={ScopeIcon} info={{ content: CARD_INFO }} colorTheme="rust">
    <div className={`flex items-center justify-between bg-forest rounded-lg p-2.5 border ${THEME_CLASSES.cobalt.group} text-xs font-mono shadow-inner`}>
      <span className="text-wool">Halves in play</span>
      <span className="text-cobalt font-bold uppercase">{scopeLabel}</span>
    </div>
  </SliderCard>
);
