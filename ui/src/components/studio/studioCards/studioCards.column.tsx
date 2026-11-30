/**
 * studioCards.column.tsx -- the column every studio tab draws its cards in. Each component its children name (a card, a
 * subtab, a row of buttons) is drawn inside its own `StudioCardBoundary`, named by the component, so a card added to a
 * tab is covered with no line of its own. Plain elements (`div`, `p`) are drawn as they are, and a Fragment's children
 * are walked, so a conditional group stands in the column as its members do.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { StudioCardBoundary } from './studioCards.boundary';

/** The classes of a tab's column: the panel's padding over the tab's background, a gap between cards. */
const COLUMN_CLASS = '-m-3 p-3 min-h-full bg-void space-y-3 text-sm';

/** What a component is called in the error: its display name, else its function's name; a memo or forward ref is read
 * through to what it wraps. */
function componentNameOf(type: unknown): string {
  if (typeof type === 'function') return (type as { displayName?: string }).displayName || type.name || 'card';
  if (typeof type === 'object' && type !== null) {
    const wrapped = type as { displayName?: string; type?: unknown; render?: unknown };
    return wrapped.displayName || componentNameOf(wrapped.type ?? wrapped.render);
  }
  return 'card';
}

/** `children`, each component element inside its own boundary. */
export function boundedCards(children: React.ReactNode): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child) || typeof child.type === 'string' || typeof child.type === 'symbol' && child.type !== React.Fragment) return child;
    if (child.type === React.Fragment) return <React.Fragment>{boundedCards(child.props.children)}</React.Fragment>;
    return <StudioCardBoundary name={componentNameOf(child.type)}>{child}</StudioCardBoundary>;
  });
}

export const StudioCardColumn: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className={COLUMN_CLASS}>{boundedCards(children)}</div>
);
