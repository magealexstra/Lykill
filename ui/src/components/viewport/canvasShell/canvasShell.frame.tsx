/**
 * The canvas shell's frame, shared by the keyboard scene and the craft scene: the viewport's box around a scene, with
 * the camera's handles the scene's `CanvasShellScene` takes, the lost-context overlay and the view selector.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useRef, useEffect, useLayoutEffect, useState } from 'react';
import type { CanvasShellHandles, ShellView } from './canvasShell.scene';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { invalidate } from '@react-three/fiber';

/** The view selector's gap to the pane's right wall, px. */
const VIEW_SELECTOR_WALL_PX = 16;

interface CanvasShellProps {
  /** The HUD over the canvas, drawn before it. */
  hud?: React.ReactNode;
  /** The scene, given the shell's handles: a `CanvasShellScene` with the scene's own content. */
  scene: (shell: CanvasShellHandles) => React.ReactNode;
  /** Overlays drawn over the canvas, under the view selector. */
  overlay?: React.ReactNode;
}

/**
 * The canvas shell's frame, shared by the keyboard scene and the craft scene: the viewport's box, the scene with the
 * camera's controls and preset, the lost-context overlay and the view selector (the camera presets) against the
 * pane's bottom-right wall. A scene drawn on demand is redrawn on a window resize.
 */
export const CanvasShell: React.FC<CanvasShellProps> = ({ hud, scene, overlay }) => {
  const [webglContextLost, setWebglContextLost] = useState(false);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  // The view selector stands against the pane's bottom-right wall and publishes its reach from the right edge, so
  // the phone's D-pad (`shell.MobileDpadNavigator.tsx`) can stand clear of it, to its left.
  const viewSelectorRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const card = viewSelectorRef.current;
    if (!card) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--viewport-selector-reach', `${card.getBoundingClientRect().width + VIEW_SELECTOR_WALL_PX}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(card);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--viewport-selector-reach');
    };
  }, []);
  const [targetView, setTargetView] = useState<ShellView | null>(null);
  const [activeView, setActiveView] = useState<ShellView>('perspective');

  // Invalidate on window resize
  useEffect(() => {
    const handleResize = () => {
      invalidate();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-void overflow-hidden">
      {hud}

      {scene({ setWebglContextLost, controlsRef, targetView, setTargetView })}

      {/* WebGL Context Lost Overlay (GPU/driver dropped the 3D context -- typically resource
          exhaustion on constrained GPUs). No automatic scene rebuild is attempted; reload
          re-creates the context cleanly. */}
      {webglContextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-void/95">
          <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-xl border border-coral/40 bg-card/95 text-center max-w-sm">
            <span className="text-sm font-mono font-bold text-coral">3D Renderer Lost Context</span>
            <span className="text-xs font-mono text-wool/80">
              The browser released the WebGL context, likely due to GPU memory pressure.
              Reload the page to continue.
            </span>
            <button
              onClick={() => window.location.reload()}
              className="mt-1 px-3 py-1.5 rounded text-xs font-mono font-bold bg-coral text-void hover:bg-coral/80 transition"
            >
              Reload
            </button>
          </div>
        </div>
      )}

      {overlay}

      {/* The view selector, against the pane's bottom-right wall. On a phone it shares the D-pad's baseline (the
          pad publishes its bottom offset) and the pad stands to its left; a pan to the right brings the card out. */}
      <div
        ref={viewSelectorRef}
        className="absolute flex flex-col gap-1.5 bg-card/85 backdrop-blur-md p-1.5 rounded-lg border border-glacier/25 text-xs font-mono text-wool shadow-md"
        style={{ bottom: 'var(--mobile-dpad-bottom, 1rem)', right: `${VIEW_SELECTOR_WALL_PX}px` }}
      >
        {(['top', 'front', 'side', 'perspective'] as const).map((view) => {
          const isActive = activeView === view;
          const activeColor = view === 'top'
            ? 'bg-aurora text-void hover:bg-aurora/80'
            : 'bg-moss text-void hover:bg-moss/80';

          return (
            <button
              key={view}
              onClick={() => {
                setTargetView(view);
                setActiveView(view);
              }}
              title={`${view.toUpperCase()} View`}
              className={`px-2.5 py-1 rounded text-2xs font-bold transition uppercase ${
                isActive ? activeColor : 'bg-form text-wool hover:bg-waters hover:text-void'
              }`}
            >
              {view === 'perspective' ? 'RESET' : view}
            </button>
          );
        })}
      </div>
    </div>
  );
};
