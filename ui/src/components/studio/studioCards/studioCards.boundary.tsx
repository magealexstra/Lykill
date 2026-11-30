/**
 * studioCards.boundary.tsx -- the error boundary round one studio card. A card whose render throws draws its error in
 * its own place, in the shared bar card (coral, the card's name and the error's message, a Retry), and every other card
 * and the viewport go on drawing; without it a throw in one card unmounts the app. The error is written to the app's log
 * (`appendLog`, the collisions bar's `[ LOG ]` tab) once, when it is caught. Retry draws the card again; a boundary
 * that is keyed by its card starts clean when the card it holds changes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { BarCard } from '@/components/common/BarCard';
import { appendLog } from '@/stores/logStore';
import { errorText } from '@/components/viewport/validation/caseFailures';

interface StudioCardBoundaryProps {
  /** The card as the error names it. */
  name: string;
  children: React.ReactNode;
}

interface StudioCardBoundaryState {
  error: Error | null;
}

export class StudioCardBoundary extends React.Component<StudioCardBoundaryProps, StudioCardBoundaryState> {
  state: StudioCardBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): StudioCardBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown): void {
    appendLog({
      level: 'error',
      source: 'app',
      message: `Card '${this.props.name}' failed to draw: ${errorText(error)}`,
      stack: error instanceof Error ? error.stack ?? null : null,
    });
  }

  render(): React.ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    return (
      <BarCard
        tone="coral"
        badge="Card error"
        title={this.props.name}
        prose={`This card failed to draw: ${errorText(error)}`}
        actions={[{ id: 'retry', label: 'Retry', onClick: () => this.setState({ error: null }) }]}
      />
    );
  }
}
