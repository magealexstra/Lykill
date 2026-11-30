/**
 * flatEdits.footGizmo.tsx -- the feet the user moves: each half's placed feet and its mount leg, both engines.
 *
 * Drawn on the Base tab, and while a foot is selected: a handle under each, at the foot's bottom face (the
 * baseplate's underside, less its leg), in the half's own frame, where the half's baseplate was last built
 * (`geometryStore.feetFrame{Side}`, `feet{Side}`). A foot at a screw follows its screw (the Positions editor moves it)
 * and has no handle. A click selects the foot (`selectFoot`) and opens the Edit menu, whose DOF card steps it through
 * the plane seam (`edit/EditKeyTab.group.tsx` `usePlaneEditSource`). THE SELECTED FOOT RAISES THE ONE SELECTION GIZMO
 * (`FootGizmo`, the baseplate's plane target), its handles under the edit bar's Translate tool, as everything selected
 * does; a foot has no turn, so the Rotate tool draws nothing on it. A left drag on the handle moves it as well, through
 * the same gizmo (the direct drag, `SelectionGizmo.directDrag.ts`), under the Select and the Translate tools. Either
 * way the handle follows the pointer on the baseplate's plane, and on release the store is written once (one undo
 * step, `moveFoot`), the mirror on the other half with it while the header's scope is both halves; Escape lets it go
 * unwritten. A foot is never refused where it is put: one standing off the baseplate, over another foot or over a
 * hole is built there and named in the collisions bar.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import type { HalfTransform } from '../../assemblyViewerTransforms';
import type { SelectedFoot } from '@/types/keyboardTypes.feet';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import { FootGizmo, type FootPlane } from '../../SelectionGizmo';
import { armDirectDrag, isDirectDragging } from '../../SelectionGizmo/SelectionGizmo.directDrag';
import { halfMatrixOf } from './flatEdits.gizmoFrame';
import { useEditGizmoColors } from './flatEdits.gizmoColors';

interface FlatEditsFootGizmoProps {
  leftTransform: HalfTransform;
  rightTransform: HalfTransform;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

/** The pointer's travel under which a press and release is a click, not a drag, mm on the plane. */
const CLICK_TRAVEL_MM = 0.5;

/** One handle: the foot, where it stands, and its bottom face's height. */
interface FootHandle {
  foot: SelectedFoot;
  at: { x: number; y: number };
  z: number;
}

const sameFoot = (a: SelectedFoot | null, b: SelectedFoot): boolean =>
  a !== null && a.side === b.side && a.at === b.at && (a.at === 'mount' || (b.at === 'placed' && a.id === b.id));

const footKey = (f: SelectedFoot): string => `${f.side}_${f.at === 'mount' ? 'mount' : f.id}`;

export const FlatEditsFootGizmo: React.FC<FlatEditsFootGizmoProps> = ({ leftTransform, rightTransform, orbitControlsRef }) => {
  const onBaseTab = useKeyboardStore((s) => s.activeStudioTab === 'baseplate');
  const selectedFoot = useKeyboardStore((s) => s.selectedFoot);
  // The edit bar's tool: the gizmo stands on the selected foot under Select and Translate, its handles under Translate.
  const tool = useKeyboardStore((s) => s.transformTool);
  const placedLeft = useKeyboardStore((s) => s.placedFeetLeft);
  const placedRight = useKeyboardStore((s) => s.placedFeetRight);
  const mountEnabled = useKeyboardStore((s) => s.mountLegEnabled);
  const mountAtLeft = useKeyboardStore((s) => s.mountLegAtLeft);
  const mountAtRight = useKeyboardStore((s) => s.mountLegAtRight);
  const frameLeft = useGeometryStore((g) => g.feetFrameLeft);
  const frameRight = useGeometryStore((g) => g.feetFrameRight);
  const feetLeft = useGeometryStore((g) => g.feetLeft);
  const feetRight = useGeometryStore((g) => g.feetRight);
  const colors = useEditGizmoColors();

  const handles = useMemo(() => {
    const out: FootHandle[] = [];
    const halves: { side: HalfSide; frame: typeof frameLeft; built: typeof feetLeft; placed: typeof placedLeft; mountAt: typeof mountAtLeft }[] = [
      { side: 'left', frame: frameLeft, built: feetLeft, placed: placedLeft, mountAt: mountAtLeft },
      { side: 'right', frame: frameRight, built: feetRight, placed: placedRight, mountAt: mountAtRight },
    ];
    for (const h of halves) {
      if (!h.frame) continue;
      // The bottom face as built: the floor less the foot's leg.
      const legOf = (match: (f: NonNullable<typeof feetLeft>[number]) => boolean): number => h.built?.find(match)?.legHeightMm ?? 0;
      for (const p of h.placed) {
        out.push({ foot: { side: h.side, at: 'placed', id: p.id }, at: { x: p.x, y: p.y }, z: h.frame.floorZ - legOf((f) => f.at === 'placed' && f.id === p.id) });
      }
      if (mountEnabled) {
        out.push({ foot: { side: h.side, at: 'mount' }, at: h.mountAt ?? h.frame.centre, z: h.frame.floorZ - legOf((f) => f.at === 'mount') });
      }
    }
    return out;
  }, [frameLeft, frameRight, feetLeft, feetRight, placedLeft, placedRight, mountEnabled, mountAtLeft, mountAtRight]);

  const [hovered, setHovered] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ key: string; at: { x: number; y: number } } | null>(null);
  const unitSphereGeo = useMemo(() => new THREE.SphereGeometry(1, 16, 16), []);
  useEffect(() => () => unitSphereGeo.dispose(), [unitSphereGeo]);

  if ((!onBaseTab && selectedFoot === null) || handles.length === 0) return null;

  const transformOf = (side: HalfSide) => (side === 'right' ? rightTransform : leftTransform);

  // A press selects the foot and opens the Edit menu; a drag from it is the gizmo's direct drag.
  const onDown = (e: ThreeEvent<PointerEvent>, handle: FootHandle) => {
    e.stopPropagation();
    const store = useKeyboardStore.getState();
    store.selectFoot(handle.foot);
    store.openEditMenu();
    armDirectDrag(e.nativeEvent, { kind: 'foot', isSelected: () => true, select: () => undefined });
  };
  /** A drag's end: the foot written where it was let go, a click's travel left alone. */
  const release = (handle: FootHandle, at: FootPlane | null) => {
    setPreview(null);
    if (at === null) return;
    const moved = Math.hypot(at.x - handle.at.x, at.y - handle.at.y);
    if (moved >= CLICK_TRAVEL_MM) useKeyboardStore.getState().moveFoot(handle.foot, at);
  };
  const selectedHandle = handles.find((h) => sameFoot(selectedFoot, h.foot));

  return (
    <>
      {(['left', 'right'] as const).map((side) => {
        const transform = transformOf(side);
        return (
          <group key={`feet_${side}`} position={transform.position} rotation={transform.rotation} scale={transform.scale}>
            {handles.filter((h) => h.foot.side === side).map((h) => {
              const key = footKey(h.foot);
              const at = preview?.key === key ? preview.at : h.at;
              const isSelected = sameFoot(selectedFoot, h.foot);
              const isHovered = hovered === key;
              const radius = isSelected ? 3.0 : isHovered ? 2.5 : 2.0;
              const color = isSelected ? colors.selected : isHovered ? colors.hovered : colors.foot;
              return (
                <mesh
                  key={key}
                  position={[at.x, at.y, h.z]}
                  geometry={unitSphereGeo}
                  scale={[radius, radius, radius]}
                  renderOrder={999}
                  onPointerDown={(e: ThreeEvent<PointerEvent>) => onDown(e, h)}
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
                    color={color}
                    emissive={color}
                    emissiveIntensity={isSelected ? 0.7 : isHovered ? 0.4 : 0.0}
                    roughness={0.2}
                    metalness={0.6}
                    depthTest={false}
                  />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {selectedHandle && tool !== 'rotate' && (
        <FootGizmo
          target={{ foot: selectedHandle.foot, frame: halfMatrixOf(transformOf(selectedHandle.foot.side)), at: selectedHandle.at, z: selectedHandle.z }}
          showHandles={tool === 'translate'}
          orbitControlsRef={orbitControlsRef}
          onDrag={(at) => setPreview({ key: footKey(selectedHandle.foot), at })}
          onRelease={(at) => release(selectedHandle, at)}
        />
      )}
    </>
  );
};
