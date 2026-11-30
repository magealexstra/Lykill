/**
 * SliderCard.theme -- each stage token's classes for the shared slider card and its sections, written in full (the
 * stylesheet reads whole class names, never built ones). The controls' borders are the tone steps (`toneSteps.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { type SliderColorTheme } from './ParamSliderWidget';

export interface SliderCardThemeClasses {
  card: string;
  title: string;
  selectorBar: string;
  group: string;
  resetHover: string;
  badgeOn: string;
  badgeOff: string;
  /** A section's rule down its left edge, under its title. */
  rule: string;
  /** The switch's focus ring and its lit knob. */
  ring: string;
  knobOn: string;
}

export const THEME_CLASSES: Record<SliderColorTheme, SliderCardThemeClasses> = {
  cobalt: { card: 'border-cobalt/25', title: 'text-cobalt', selectorBar: 'border-cobalt/25', group: 'border-cobalt/20', resetHover: 'hover:text-cobalt', badgeOn: 'border-cobalt/40 text-cobalt', badgeOff: 'border-cobalt/20 text-wool/60', rule: 'border-cobalt/20', ring: 'focus:ring-cobalt/50', knobOn: 'bg-cobalt text-forest' },
  amethyst: { card: 'border-amethyst/25', title: 'text-amethyst', selectorBar: 'border-amethyst/25', group: 'border-amethyst/20', resetHover: 'hover:text-amethyst', badgeOn: 'border-amethyst/40 text-amethyst', badgeOff: 'border-amethyst/20 text-wool/60', rule: 'border-amethyst/20', ring: 'focus:ring-amethyst/50', knobOn: 'bg-amethyst text-forest' },
  waters: { card: 'border-waters/25', title: 'text-waters', selectorBar: 'border-waters/25', group: 'border-waters/20', resetHover: 'hover:text-waters', badgeOn: 'border-waters/40 text-waters', badgeOff: 'border-waters/20 text-wool/60', rule: 'border-waters/20', ring: 'focus:ring-waters/50', knobOn: 'bg-waters text-forest' },
  aurora: { card: 'border-aurora/25', title: 'text-aurora', selectorBar: 'border-aurora/25', group: 'border-aurora/20', resetHover: 'hover:text-aurora', badgeOn: 'border-aurora/40 text-aurora', badgeOff: 'border-aurora/20 text-wool/60', rule: 'border-aurora/20', ring: 'focus:ring-aurora/50', knobOn: 'bg-aurora text-forest' },
  rust: { card: 'border-rust/25', title: 'text-rust', selectorBar: 'border-rust/25', group: 'border-rust/20', resetHover: 'hover:text-rust', badgeOn: 'border-rust/40 text-rust', badgeOff: 'border-rust/20 text-wool/60', rule: 'border-rust/20', ring: 'focus:ring-rust/50', knobOn: 'bg-rust text-forest' },
  sage: { card: 'border-sage/25', title: 'text-sage', selectorBar: 'border-sage/25', group: 'border-sage/20', resetHover: 'hover:text-sage', badgeOn: 'border-sage/40 text-sage', badgeOff: 'border-sage/20 text-wool/60', rule: 'border-sage/20', ring: 'focus:ring-sage/50', knobOn: 'bg-sage text-forest' },
  glacier: { card: 'border-glacier/25', title: 'text-glacier', selectorBar: 'border-glacier/25', group: 'border-glacier/20', resetHover: 'hover:text-glacier', badgeOn: 'border-glacier/40 text-glacier', badgeOff: 'border-glacier/20 text-wool/60', rule: 'border-glacier/20', ring: 'focus:ring-glacier/50', knobOn: 'bg-glacier text-forest' },
  coral: { card: 'border-coral/25', title: 'text-coral', selectorBar: 'border-coral/25', group: 'border-coral/20', resetHover: 'hover:text-coral', badgeOn: 'border-coral/40 text-coral', badgeOff: 'border-coral/20 text-wool/60', rule: 'border-coral/20', ring: 'focus:ring-coral/50', knobOn: 'bg-coral text-forest' },
};
