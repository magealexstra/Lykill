/**
 * KeyboardCanvas.tipDots -- THE FINGERTIP DOTS: while the overlay is shown (`tipOverlayShown`), a purple dot (the
 * amethyst token, the hand's) at each posed hand's fingertip: on each key that carries one (`KeyNode.tipDot`, each
 * finger column's home key and the primary thumb on a well), up the key's own Z by the reference height over its seat,
 * where the fingertip rests on the cap, and a few mm more so it stands clear of the cap. Drawn over the case.
 *
 * A press on a dot selects it (`selectTipDot`, the rest of the selection let go) and opens the Edit menu, whose DOF card
 * steps it and names its finger and offset; the selected dot raises the fingertip's gizmo target (`TipDotGizmo`), its
 * handles under the edit bar's Translate tool, and a left drag on the dot moves it as well (the direct drag).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useThemeStore } from '@/stores/themeStore';
import { activeTipDotOf } from '@/types/keyboardTypes.tipDots';
import type { KeyNode } from '@/types/keyboardTypes';
import type { HalfTransform } from '../assemblyViewerTransforms';
import { TipDotGizmo, tipDotPointOf } from '../SelectionGizmo';
import { armDirectDrag, isDirectDragging } from '../SelectionGizmo/SelectionGizmo.directDrag';

interface KeyboardCanvasTipDotsProps {
  leftNodes: KeyNode[];
  rightNodes: KeyNode[];
  leftTransform: HalfTransform;
  rightTransform: HalfTransform;
  showLeft: boolean;
  showRight: boolean;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

/** How far over the cap top a dot stands, mm. */
export const DOT_CLEAR_MM = 3;

/** The amethyst token's colour, read again on a theme change (it is theme-scoped). */
function useAmethyst(): string {
  const theme = useThemeStore((s) => s.theme);
  return useMemo(() => {
    void theme;
    if (typeof document === 'undefined') return 'white';
    const value = getComputedStyle(document.documentElement).getPropertyValue('--nordic-amethyst').trim();
    if (!value) throw new Error('the colour token --nordic-amethyst is not defined (tokens.css)');
    return value;
  }, [theme]);
}

export const KeyboardCanvasTipDots: React.FC<KeyboardCanvasTipDotsProps> = ({
  leftNodes, rightNodes, leftTransform, rightTransform, showLeft, showRight, orbitControlsRef,
}) => {
  const shown = useKeyboardStore((s) => s.tipOverlayShown);
  const active = useKeyboardStore(activeTipDotOf);
  const hRef = useKeyboardStore((s) => s.hRef);
  const tool = useKeyboardStore((s) => s.transformTool);
  const amethyst = useAmethyst();
  const [hovered, setHovered] = useState<string | null>(null);
  const unitSphereGeo = useMemo(() => new THREE.SphereGeometry(1, 16, 16), []);
  useEffect(() => () => unitSphereGeo.dispose(), [unitSphereGeo]);

  if (!shown) return null;
  const liftMm = hRef + DOT_CLEAR_MM;
  const halves = [
    { side: 'left' as const, nodes: showLeft ? leftNodes : [], transform: leftTransform },
    { side: 'right' as const, nodes: showRight ? rightNodes : [], transform: rightTransform },
  ];
  const selected = active ? halves.find((h) => h.side === active.side)?.nodes.find((n) => n.tipDot === active.target) : undefined;

  return (
    <>
      {halves.map(({ side, nodes, transform }) => (
        <group key={`tip_dots_${side}`} position={transform.position} rotation={transform.rotation} scale={transform.scale}>
          {nodes.filter((n) => n.tipDot !== undefined).map((n) => {
            const target = n.tipDot!;
            const key = `${side}_${target}`;
            const isSelected = active?.side === side && active.target === target;
            const isHovered = hovered === key;
            const radius = isSelected ? 3.2 : isHovered ? 2.8 : 2.4;
            return (
              <mesh
                key={key}
                position={tipDotPointOf(n, liftMm)}
                geometry={unitSphereGeo}
                scale={[radius, radius, radius]}
                renderOrder={999}
                onPointerDown={(e: ThreeEvent<PointerEvent>) => {
                  e.stopPropagation();
                  const store = useKeyboardStore.getState();
                  store.selectTipDot({ side, target });
                  store.openEditMenu();
                  armDirectDrag(e.nativeEvent, { kind: 'tipDot', isSelected: () => true, select: () => undefined });
                }}
                // The key under the dot takes no click through it.
                onClick={(e: ThreeEvent<MouseEvent>) => e.stopPropagation()}
                onPointerOver={(e: ThreeEvent<PointerEvent>) => {
                  e.stopPropagation();
                  setHovered(key);
                  document.body.style.cursor = 'pointer';
                }}
                onPointerOut={(e: ThreeEvent<PointerEvent>) => {
                  e.stopPropagation();
                  if (isDirectDragging()) return;
                  setHovered(null);
                  document.body.style.cursor = 'auto';
                }}
              >
                <meshStandardMaterial
                  color={amethyst}
                  emissive={amethyst}
                  emissiveIntensity={isSelected ? 0.8 : isHovered ? 0.5 : 0.25}
                  roughness={0.3}
                  metalness={0.2}
                  depthTest={false}
                />
              </mesh>
            );
          })}
        </group>
      ))}
      {active && selected && tool !== 'rotate' && (
        <TipDotGizmo
          node={selected}
          target={active.target}
          side={active.side}
          halfTransform={active.side === 'right' ? rightTransform : leftTransform}
          liftMm={liftMm}
          showHandles={tool === 'translate'}
          orbitControlsRef={orbitControlsRef}
        />
      )}
    </>
  );
};
