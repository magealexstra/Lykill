/**
 * The badge: one static tag for any fact the badge generator returns (`boardBadges.ts`). Its colour is its owner's
 * tone: a stage's, read by the stage's name through the tone steps (`STAGE_TONE`); the system cobalt for a type
 * badge; the neutral wool for a fact no stage owns. A window draws `Badge` and chooses no colour.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';

import type { BadgeOwner, BoardBadge } from './boardBadges';
import { STAGE_TONE, TONE_TEXT, type StepTone } from './toneSteps';

/** The tone a badge wears: `StepTone`, or `wool` for a fact no stage owns. */
type BadgeTone = StepTone | 'wool';

/** The tone of a badge owner: the type badges take the system cobalt, a stage's badge the stage's tone. */
function badgeToneOf(owner: BadgeOwner): BadgeTone {
  if (owner === 'type') return 'cobalt';
  if (owner === 'none') return 'wool';
  return STAGE_TONE[owner];
}

/** A badge is a static tag, not a stepped control: its frame is the tone at 30 percent over the tone at 15. */
const BADGE_FRAME: Record<BadgeTone, string> = {
  coral: 'bg-coral/15 border-coral/30',
  sage: 'bg-sage/15 border-sage/30',
  cobalt: 'bg-cobalt/15 border-cobalt/30',
  rust: 'bg-rust/15 border-rust/30',
  waters: 'bg-waters/15 border-waters/30',
  amethyst: 'bg-amethyst/15 border-amethyst/30',
  aurora: 'bg-aurora/15 border-aurora/30',
  glacier: 'bg-glacier/15 border-glacier/30',
  wool: 'bg-card/60 border-wool/40',
};

const badgeText = (tone: BadgeTone): string => (tone === 'wool' ? 'text-wool' : TONE_TEXT[tone]);

interface BadgeProps {
  badge: BoardBadge;
  /** Layout classes of the window the badge sits in (a truncating name, say); the tone stays the badge's. */
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ badge, className = '' }) => {
  const tone = badgeToneOf(badge.owner);
  return (
    <span className={`inline-block rounded border px-2 py-0.5 font-mono text-xs-plus font-semibold ${BADGE_FRAME[tone]} ${badgeText(tone)} ${className}`}>
      {badge.text}
    </span>
  );
};
