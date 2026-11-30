/**
 * The bar card: the one card every line of the collisions bar is drawn with. A line is a tone, a badge, an optional
 * title, an optional measurement, a focus button, an info popover, its prose, its actions (the buttons of the fix the
 * line carries) and its recommendation. A card whose line names a body the viewport can select takes `onSelect`, and a
 * click on the card does it; a button inside the card does its own act and stops the click. The card's text is
 * selectable and copyable whether or not the card is a button (`select-text`), and a drag that leaves text selected
 * is no click (`textIsSelected`), so copying a line never picks its bodies.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Crosshair, Info } from 'lucide-react';
import { InfoPopover } from './InfoPopover';

/** Whether text stands selected on the page: true at the click that ends a selecting drag, false at a plain click
 * (whose press clears any selection first). */
export const textIsSelected = (): boolean => window.getSelection()?.isCollapsed === false;

/** A line's tone: a blocking line coral, a caution aurora, a held move the deficit amber, a note waters. */
export type BarCardTone = 'coral' | 'aurora' | 'deficit' | 'waters';

/** The classes a tone wears, one table: the card's frame, its badge, its text, the focus button and an action button. */
const TONES: Record<BarCardTone, { card: string; badge: string; text: string; button: string; action: string }> = {
  coral: {
    card: 'border-coral/30 hover:border-coral/60',
    badge: 'bg-coral/20 text-coral border-coral/30',
    text: 'text-coral',
    button: 'hover:bg-coral/20 text-coral',
    action: 'border-coral/30 text-coral hover:bg-coral/20',
  },
  aurora: {
    card: 'border-aurora/30 hover:border-aurora/60',
    badge: 'bg-aurora/20 text-aurora border-aurora/30',
    text: 'text-aurora',
    button: 'hover:bg-aurora/20 text-aurora',
    action: 'border-aurora/30 text-aurora hover:bg-aurora/20',
  },
  deficit: {
    card: 'border-deficit/30 hover:border-deficit/60',
    badge: 'bg-deficit/20 text-deficit border-deficit/30',
    text: 'text-deficit',
    button: 'hover:bg-deficit/20 text-deficit',
    action: 'border-deficit/30 text-deficit hover:bg-deficit/20',
  },
  waters: {
    card: 'border-waters/30',
    badge: 'bg-waters/20 text-waters border-waters/30',
    text: 'text-waters',
    button: 'hover:bg-waters/20 text-waters',
    action: 'border-waters/30 text-waters hover:bg-waters/20',
  },
};

/** The text class of a tone, for the links a line's prose carries. */
export const barCardTextOf = (tone: BarCardTone): string => TONES[tone].text;

/** One button of a card: the fix the line carries, turned into a button. */
export interface BarCardAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
}

export interface BarCardProps {
  tone: BarCardTone;
  /** The kind's tag. */
  badge: string;
  /** The bodies the line is between. */
  title?: React.ReactNode;
  /** The figure the line measures. */
  measurement?: string;
  /** The focus button: it selects the line's first body in the viewport. */
  focus?: { title: string; onClick: () => void };
  /** The (i) beside the figure: what stands behind the line. */
  info?: { title: string; content: React.ReactNode };
  prose: React.ReactNode;
  actions?: readonly BarCardAction[];
  recommendation?: string;
  /** A click on the card. Absent: the card is no button. */
  onSelect?: () => void;
}

export const BarCard: React.FC<BarCardProps> = ({ tone, badge, title, measurement, focus, info, prose, actions = [], recommendation, onSelect }) => {
  const wears = TONES[tone];
  const hasTools = measurement !== undefined || focus !== undefined || info !== undefined;
  const selectable = onSelect
    ? {
        onClick: () => { if (!textIsSelected()) onSelect(); },
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) onSelect();
        },
        role: 'button',
        tabIndex: 0,
      }
    : {};
  return (
    <div
      className={`p-3 rounded-lg bg-form border transition flex flex-col gap-1.5 select-text ${wears.card}${onSelect ? ' cursor-pointer' : ''}`}
      {...selectable}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`px-1.5 py-0.5 rounded font-bold text-2xs uppercase border ${wears.badge}`}>{badge}</span>
          {title !== undefined && <span className="text-pastel font-bold">{title}</span>}
        </div>

        {hasTools && (
          <div className="flex items-center gap-2">
            {measurement !== undefined && <span className={`text-2xs font-mono font-bold ${wears.text}`}>{measurement}</span>}
            {info && (
              <span onClick={(e) => e.stopPropagation()} role="presentation">
                <InfoPopover title={info.title} content={info.content} />
              </span>
            )}
            {focus && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); focus.onClick(); }}
                title={focus.title}
                className={`p-1 rounded transition ${wears.button}`}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <p className="text-xs-plus text-wool/90">{prose}</p>

      {actions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={(e) => { e.stopPropagation(); action.onClick(); }}
              className={`flex items-center gap-1.5 px-2 py-1 rounded border text-2xs font-bold transition ${wears.action}`}
            >
              {action.icon}
              {action.label}
            </button>
          ))}
        </div>
      )}

      {recommendation !== undefined && (
        <div className="mt-1 pt-1.5 border-t border-glacier/15 text-2xs text-waters flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-waters/80" />
          <span>{recommendation}</span>
        </div>
      )}
    </div>
  );
};
