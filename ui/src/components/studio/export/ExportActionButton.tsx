/**
 * ExportActionButton -- the Export tab's one download button: an icon tile, the action's name, a line saying what it
 * writes, and a download arrow (a spinner while the action runs). The tile, the icon and the border wear the tone of
 * what the action exports (`tone`; the border is the tone steps, `common/toneSteps.ts`); disabled, it is half opaque
 * with its reason in the title. With `info`, the popover's (i) stands at the left inside the button's box, and the outer
 * control is a `div` with `role="button"` (the popover's trigger is itself a button, and a button inside a button is
 * invalid HTML); Enter and Space act only when the key press is on the outer control.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Download, RefreshCw, type LucideIcon } from 'lucide-react';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_TEXT, type StepTone } from '@/components/common/toneSteps';
import { InfoPopover } from '@/components/common/InfoPopover';

/** The icon tile's fill and border by tone, written in full (the stylesheet reads whole class names). */
const TILE_CLASSES: Record<StepTone, string> = {
  coral: 'bg-coral/10 border-coral/25',
  sage: 'bg-sage/10 border-sage/25',
  cobalt: 'bg-cobalt/10 border-cobalt/25',
  rust: 'bg-rust/10 border-rust/25',
  waters: 'bg-waters/10 border-waters/25',
  amethyst: 'bg-amethyst/10 border-amethyst/25',
  aurora: 'bg-aurora/10 border-aurora/25',
  glacier: 'bg-glacier/10 border-glacier/25',
};

interface ExportActionButtonProps {
  icon: LucideIcon;
  /** The tone of what the action exports: sage for the solids, aurora for the user's edits, glacier for the hardware. */
  tone: StepTone;
  name: string;
  /** What the action writes, or why it cannot. */
  hint: string;
  onClick: () => void;
  disabled?: boolean;
  /** The action is running: the arrow spins. */
  busy?: boolean;
  title?: string;
  /** The (i)'s description; absent, the button has none. */
  info?: string;
}

/** `TONE_DISABLED` for the `div` control, which has no `:disabled`: the same look by its `aria-disabled`. */
const DIV_DISABLED = 'aria-disabled:opacity-50 aria-disabled:border aria-disabled:cursor-not-allowed';

const BUTTON_BASE = 'w-full flex items-center justify-between p-3 rounded-lg bg-forest transition-all shadow-sm group text-left';

export const ExportActionButton: React.FC<ExportActionButtonProps> = ({ icon: Icon, tone, name, hint, onClick, disabled = false, busy = false, title, info }) => {
  const inside = (
    <>
      <div className="flex items-center gap-3">
        {info !== undefined && <InfoPopover title={name} content={info} />}
        <div className={`w-8 h-8 rounded-md border ${TILE_CLASSES[tone]} flex items-center justify-center shrink-0 group-hover:scale-105 transition`}>
          <Icon className={`w-4 h-4 ${TONE_TEXT[tone]}`} />
        </div>
        <div>
          <div className="font-bold text-pastel text-sm">{name}</div>
          <div className="text-xs text-wool font-mono mt-0.5">{hint}</div>
        </div>
      </div>
      {busy
        ? <RefreshCw className="w-4 h-4 text-wool animate-spin flex-shrink-0" />
        : <Download className="w-4 h-4 text-wool group-hover:text-pastel transition flex-shrink-0" />}
    </>
  );
  if (info === undefined) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={title}
        className={`${BUTTON_BASE} ${TONE_BORDER[tone]} ${TONE_HOVER[tone]} ${TONE_DISABLED} active:scale-[0.99]`}
      >
        {inside}
      </button>
    );
  }
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onClick={() => { if (!disabled) onClick(); }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || disabled) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      title={title}
      className={`${BUTTON_BASE} ${TONE_BORDER[tone]} ${TONE_HOVER[tone]} ${DIV_DISABLED} ${disabled ? '' : 'cursor-pointer active:scale-[0.99]'}`}
    >
      {inside}
    </div>
  );
};
