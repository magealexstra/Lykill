/**
 * Viewport Multi-Modal Mode Selector (3D / Thickness).
 *
 * Implements segmented glassmorphic mode switching across:
 * - [ 3D ]: Standard 3D perspective Canvas with OrbitControls and PBR shaders (Cobalt Blue).
 * - Thickness: Heatmap validation for wall and switch plate clearance (Aurora Amber).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Box, Gauge } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT, type StepTone } from '@/components/common/toneSteps';
import type { ViewportMode } from '@/types/keyboardTypes';

interface ViewportModeOption {
  id: ViewportMode;
  label: string;
  tooltip: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
  tone: StepTone;
  /** What the lit button carries besides its tone steps: the surface and the glow. */
  activeExtra: string;
}

const VIEWPORT_MODES: ViewportModeOption[] = [
  {
    id: '3d',
    label: '3D',
    tooltip: '3D CAD Perspective & Assembly Viewport (Orbit Controls)',
    shortcut: '1',
    icon: Box,
    tone: 'cobalt',
    activeExtra: 'bg-card shadow-nordic-glow',
  },
  {
    id: 'thickness',
    label: 'Thickness',
    tooltip: 'Plate & Sidewall Thickness Heatmap Clearance Inspection',
    shortcut: '2',
    icon: Gauge,
    tone: 'aurora',
    activeExtra: 'bg-card shadow-nordic-amber',
  },
];

export interface ViewportModeSelectorProps {
  className?: string;
  /** The header has no room for the words (`AppHeader`): each button is its icon, and keeps its title and its label. */
  iconOnly?: boolean;
}

export const ViewportModeSelector: React.FC<ViewportModeSelectorProps> = ({ className = '', iconOnly = false }) => {
  const { viewportMode, setViewportMode } = useKeyboardStore(
    useShallow((s) => ({
      viewportMode: s.viewportMode,
      setViewportMode: s.setViewportMode,
    }))
  );

  return (
    <div
      className={`flex items-center bg-forest rounded-lg p-1 border border-glacier/20 shadow-inner text-xs font-mono select-none ${className}`}
      role="group"
      aria-label="Viewport Mode Selector"
    >
      <div className="flex items-center gap-1">
        {VIEWPORT_MODES.map((item) => {
          const isActive = viewportMode === item.id;
          const IconComponent = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setViewportMode(item.id)}
              title={`${item.tooltip} (Shortcut: ${item.shortcut})`}
              aria-label={item.label}
              aria-pressed={isActive}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all font-medium duration-150 ${
                isActive
                  ? `${item.activeExtra} ${TONE_SELECTED[item.tone]} ${TONE_TEXT[item.tone]} font-bold scale-[1.02]`
                  : `${TONE_OPTION[item.tone]} hover:bg-card/40 active:scale-[0.97]`
              }`}
            >
              <IconComponent className={`w-3.5 h-3.5 ${isActive ? TONE_TEXT[item.tone] : 'text-wool'}`} />
              {!iconOnly && <span>{item.label}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};
