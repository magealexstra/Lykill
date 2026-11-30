/**
 * Key Matrix Studio Tab: a drill-down with its breadcrumb at the top (`KeyMatrixTab.breadcrumb.tsx`). The level shown
 * is the store's `matrixLevel`, kept across tab changes and set by every board open:
 * 1. Top: two buttons, PCB and Custom.
 * 2. PCB: the PCB boards' dropdown (`KeyMatrixTab.pcbLevel.tsx`).
 * 3. Custom: the Ergonomics button (the Ergonomics page; it needs no board), then Flat and Welled.
 * 4. Flat or Welled, the key well mode itself: Board and Thumb, the halves then the board dropdown (`customLevel/`).
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import React, { useState } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { MatrixDestination } from '@/types/keyboardTypes';
import { MatrixBreadcrumb } from './keymatrix/KeyMatrixTab.breadcrumb';
import { PcbLevel } from './keymatrix/KeyMatrixTab.pcbLevel';
import { CustomLevel } from './keymatrix/customLevel';
import { CircuitBoard, Box, Hand, Square, Layers } from 'lucide-react';
import { LevelButton } from '@/components/common/LevelButton';
import { StudioCardColumn } from './studioCards';

const ErgonomicsTab = React.lazy(() => import('./ErgonomicsTab').then((m) => ({ default: m.ErgonomicsTab })));

interface LevelChoice {
  destination: MatrixDestination;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TOP_CHOICES: readonly LevelChoice[] = [
  { destination: 'pcb', label: 'PCB', icon: CircuitBoard },
  { destination: 'custom', label: 'Custom', icon: Box },
];

const WELL_CHOICES: readonly LevelChoice[] = [
  { destination: 'flat', label: 'Flat', icon: Square },
  { destination: 'welled', label: 'Welled', icon: Layers },
];

export const KeyMatrixTab: React.FC = () => {
  const level = useKeyboardStore((s) => s.matrixLevel);
  const enterMatrixLevel = useKeyboardStore((s) => s.enterMatrixLevel);
  const [handOpen, setHandOpen] = useState(false);

  const choiceButtons = (choices: readonly LevelChoice[]) => (
    <div className="grid grid-cols-2 gap-3">
      {choices.map(({ destination, label, icon }) => (
        <LevelButton
          key={destination}
          testId={`matrix-level-${destination}`}
          label={label}
          icon={icon}
          onClick={() => enterMatrixLevel(destination)}
        />
      ))}
    </div>
  );

  return (
    <StudioCardColumn>
      <MatrixBreadcrumb />

      {level === 'top' && choiceButtons(TOP_CHOICES)}

      {level === 'pcb' && <PcbLevel />}

      {level === 'custom' && (
        <>
          <LevelButton testId="matrix-hand" label="Ergonomics" icon={Hand} tone="amethyst" onClick={() => setHandOpen(true)} />
          {choiceButtons(WELL_CHOICES)}
        </>
      )}

      {level === 'well' && <CustomLevel />}

      {handOpen && (
        <React.Suspense fallback={null}>
          <ErgonomicsTab onClose={() => setHandOpen(false)} />
        </React.Suspense>
      )}
    </StudioCardColumn>
  );
};
