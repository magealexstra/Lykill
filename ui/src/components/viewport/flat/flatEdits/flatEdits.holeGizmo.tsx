/**
 * flatEdits.holeGizmo.tsx -- the Cutter's holes the user moves: a CENTRE DOT on each hole's surface, both engines, the
 * placed foot's pattern (`flatEdits.footGizmo.tsx`).
 *
 * Each dot stands at its hole's centre on the surface as the half last built it (`holes/holes.frames.ts`): the plate's
 * top, the base's underside, or the wall's outer face at the hole's height. THE DOT IS SEEN ONLY ON HOVER OR WHILE ITS
 * HOLE IS SELECTED (it stands there unseen otherwise, so the hole itself is what the viewport shows; the pointer over
 * it brings the dot up). THE PICK TARGET IS THE HOLE'S OWN FACE: an unseen shape of the hole's size on its plane takes
 * the press and the hover, so a tap anywhere on the hole as it looks is a hit. A click selects the hole (`selectHole`) and
 * opens the Edit menu, whose DOF card steps it through the plane seam (`edit/EditKeyTab.group.tsx`
 * `usePlaneEditSource`). THE SELECTED HOLE RAISES THE ONE SELECTION GIZMO (`FootGizmo` on the hole's plane,
 * `SelectionGizmo.hole.ts`): its handles under the edit bar's Translate tool, and a left drag on the dot moves it as well
 * (the direct drag). The dot follows the pointer on its surface's plane and on release the store is written once (one
 * undo step, `moveHole`), the mirror with it while the header's scope is both halves; Escape lets it go unwritten. A
 * hole is never refused where it is put: one that cuts nothing is drawn there and named in the collisions bar
 * (`holes/holes.issues.ts`, published from here).
 *
 * A CRAFT'S HOLES (`CraftHoleGizmo`, mounted by the craft scene): the same dot (`HoleDot`) on each hole of each panel's
 * Cutter list, on the panel's outer face as the scene draws it, the same `FootGizmo` on the selected one with the
 * panel's frame its target (`SelectionGizmo.craftPanel.ts` `craftHolePlaneTargetOf`). A click chooses the panel and
 * selects the hole (`chooseHole`) and opens the Edit menu; the release writes the hole's place once, one undo step of
 * the craft's history (`studio/craft/craftPlacing.ts`). A hole off its panel is named by the panel's build.
 *
 * A BORED PART'S BORE (a heat insert, `holes/holes.frames.ts` `useBoreHoles`) is one more hole of the family: its mouth
 * is laid on the same surface by the same target (`holePlaneTargetOf`) and drawn by the same `HoleDot`. THE BORE'S DOT IS
 * A MARK OF WHERE THE FACE STANDS THAT SELECTS ITS PART (`BoreDot`), drawn as a hole's dot is: unseen at rest, lit while
 * the pointer is over it or its part is in the selection. A click on it is a click on the part
 * (`selectPart`, Ctrl-click `toggleSelectedPart`, then the Edit menu), through the pickable handlers a part's node wears
 * (`useKeyPointerHandlers`, so the Assign and Match picks and the right-click menu are the part's too), and the pointer
 * over it lights it as a hole's dot is lit. It takes no drag: the part's gizmo, as a part, moves the insert. On the plate it stands at the dot's own height (the bore's `z`), which a welled plate's key
 * sets apart from the plate's top.
 *
 * THE DOT WEARS THE BAR'S TONE (`flatEdits.holeTones.ts`): the verified green while no line of the collisions bar names its
 * hole, the caution tone while a caution line does, the blocking tone while a blocking line does. Selected and hovered
 * differ from the rest by size and glow alone.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectedPartsOf } from '@/stores/keyboardStore/selectionActions';
import { useCraftStore } from '@/stores/craftStore';
import { facePanelsOf } from '@/components/studio/craft/craftPartEdits';
import { placeSelectedCraftHole } from '@/components/studio/craft/craftPlacing';
import type { SmidBoxFace } from '@/types/lykillSmid';
import type { HoleRecord } from '@/types/keyboardTypes.holes';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import type { HalfTransform } from '../../assemblyViewerTransforms';
import { FootGizmo, type FootPlane } from '../../SelectionGizmo';
import { armDirectDrag, isDirectDragging } from '../../SelectionGizmo/SelectionGizmo.directDrag';
import { holePlaneTargetOf, type HolePlaneTarget } from '../../SelectionGizmo/SelectionGizmo.hole';
import { craftHolePlaneTargetOf } from '../../SelectionGizmo/SelectionGizmo.craftPanel';
import { useBoreHoles, useHoleFrames } from '../../holes/holes.frames';
import { useKeyPointerHandlers } from '../../keyModels/keyModels.keyPointer';
import { useHoleIssues } from '../../holes/holes.issues';
import { holeNameOf, type HoleCut } from '../../holes/holes.cut';
import { halfMatrixOf } from './flatEdits.gizmoFrame';
import { useEditGizmoColors, type EditGizmoColors } from './flatEdits.gizmoColors';
import { craftPanelNameOf } from '../../CraftCanvas/craftPanel.hook';
import type { DotSubject, DotTone } from './flatEdits.holeTones';
import { toneColorOf, useCraftHoleTones, useDotTones } from './flatEdits.holeTones.hook';

interface FlatEditsHoleGizmoProps {
  leftTransform: HalfTransform;
  rightTransform: HalfTransform;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

/** The pointer's travel under which a press and release is a click, not a drag, mm on the plane. */
const CLICK_TRAVEL_MM = 0.5;

const holeKey = (h: Pick<HoleRecord, 'side' | 'id'>): string => `${h.side}_${h.id}`;

/** The pointer handlers a pickable wears (`useKeyPointerHandlers`). */
type PickHandlers = ReturnType<typeof useKeyPointerHandlers>;

interface HoleDotProps {
  centre: THREE.Vector3;
  geometry: THREE.SphereGeometry;
  isSelected: boolean;
  isHovered: boolean;
  /** The dot's colour: the tone the collisions bar gives the lines that name its hole (`toneColorOf`). */
  color: string;
  /** THE PICK TARGET: the hole's own face, its shape and size on its plane (`turn`: the plane's axes in the dot's
   * frame), unseen; a press or the pointer anywhere on the hole takes the dot, so a tap on the hole as it looks selects
   * it, not only a hit on the dot's sphere. */
  face: { shape: 'circle' | 'square'; sizeMm: number; turn: THREE.Quaternion };
  /** A bored part's bore: a mark with no drag of its own; the dot and its pick face take the press, and
   * these handlers (the part's own pickable ones) select the part. */
  bore?: PickHandlers;
  /** A hole's press (a bore's is `bore`'s). */
  onDown?: (e: ThreeEvent<PointerEvent>) => void;
  onHover: (on: boolean) => void;
}

/** One hole's dot: a sphere at `centre` in the tone of the bar's lines for its hole, larger and brighter while hovered or
 * selected, drawn over the case. */
const HoleDot: React.FC<HoleDotProps> = ({ centre, geometry, isSelected, isHovered, color, face, bore, onDown, onHover }) => {
  const radius = isSelected ? 2.2 : isHovered ? 1.8 : 1.4;
  const faceGeo = useMemo(() => (face.shape === 'circle' ? new THREE.CircleGeometry(0.5, 32) : new THREE.PlaneGeometry(1, 1)), [face.shape]);
  useEffect(() => () => faceGeo.dispose(), [faceGeo]);
  const handlers = {
    onPointerDown: onDown,
    // The surface under the dot takes no click through it (a craft's panel would choose itself and let the hole go).
    onClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover(true);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (isDirectDragging()) return;
      onHover(false);
      document.body.style.cursor = 'auto';
    },
  };
  return (
    <group position={centre}>
      <mesh geometry={faceGeo} quaternion={face.turn} scale={[face.sizeMm, face.sizeMm, 1]} renderOrder={998} {...handlers} {...bore}>
        <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometry} scale={[radius, radius, radius]} renderOrder={999} {...handlers} {...bore}>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isSelected ? 0.7 : 0.4}
          roughness={0.2}
          metalness={0.6}
          depthTest={false}
          transparent
          opacity={isSelected || isHovered ? 1 : 0}
        />
      </mesh>
    </group>
  );
};

/** True when part `id` on `side` is in the selection now. */
const isPartHeld = (id: string, side: HalfSide): boolean => selectedPartsOf(useKeyboardStore.getState()).some((p) => p.id === id && p.side === side);

/** A bore's dot: the `HoleDot` drawn as a mark, wearing the pickable handlers of its part (those of the part's node,
 * `KeyboardCanvas.partNode.tsx`): a click selects the part (Ctrl-click adds it or takes it out) and opens the Edit menu.
 * No `inSelection` is given to the handlers, so the press arms no drag; the right-click's `held` is the part's. */
const BoreDot: React.FC<Omit<HoleDotProps, 'bore' | 'onDown' | 'isSelected' | 'color'> & { hole: HoleCut; colors: EditGizmoColors; toneOf: (dot: DotSubject) => DotTone }> = ({ hole, colors, toneOf, ...dot }) => {
  const { partId, side } = hole;
  if (partId === undefined) throw new Error(`The bore \`${hole.id}\` on the ${side} half names no part: its dot has none to select.`);
  const color = toneColorOf(colors, toneOf({ kind: 'bore', side, partId }));
  const isSelected = useKeyboardStore((s) => selectedPartsOf(s).some((p) => p.id === partId && p.side === side));
  const pick = useKeyPointerHandlers(`${partId}-${side}`, side, (_key, isCtrl) => {
    const store = useKeyboardStore.getState();
    if (isCtrl) store.toggleSelectedPart({ id: partId, side });
    else store.selectPart({ id: partId, side });
    store.openEditMenu();
  }, undefined, { id: partId, kind: 'part', side }, { target: { kind: 'part', id: partId, side }, held: () => isPartHeld(partId, side) });
  return <HoleDot {...dot} color={color} isSelected={isSelected} bore={pick} />;
};

export const FlatEditsHoleGizmo: React.FC<FlatEditsHoleGizmoProps> = ({ leftTransform, rightTransform, orbitControlsRef }) => {
  const holes = useKeyboardStore((s) => s.holes);
  const selected = useKeyboardStore((s) => s.selectedHole);
  const tool = useKeyboardStore((s) => s.transformTool);
  const frames = useHoleFrames();
  const colors = useEditGizmoColors();
  const toneOf = useDotTones();
  // A hole that cuts nothing is named in the collisions bar.
  useHoleIssues();
  const [hovered, setHovered] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ key: string; at: FootPlane } | null>(null);
  const unitSphereGeo = useMemo(() => new THREE.SphereGeometry(1, 16, 16), []);
  useEffect(() => () => unitSphereGeo.dispose(), [unitSphereGeo]);

  const transformOf = (side: HalfSide) => (side === 'right' ? rightTransform : leftTransform);
  const targets = holes.flatMap((h) => {
    const t = holePlaneTargetOf(h, frames[h.side], halfMatrixOf(transformOf(h.side)));
    return t ? [{ hole: h, ...t }] : [];
  });
  // The bores of the bored parts: the same target, the mark at the bore's own height on the plate; a blind bore's
  // (`HoleCut.cavity`, on the base) at its mouth on the base's inner face.
  const boreTargets = [...useBoreHoles('left'), ...useBoreHoles('right')].flatMap((b) => {
    const t = holePlaneTargetOf(b, frames[b.side], halfMatrixOf(transformOf(b.side)));
    const base = frames[b.side].base;
    const centre = b.surface === 'plate' && b.z !== undefined ? t?.centre.clone().setZ(b.z) : b.surface === 'base' && b.cavity && base ? t?.centre.clone().setZ(base.innerZ) : t?.centre;
    return t && centre ? [{ hole: b, ...t, centre }] : [];
  });
  if (targets.length === 0 && boreTargets.length === 0) return null;

  const onDown = (e: ThreeEvent<PointerEvent>, hole: HoleRecord) => {
    e.stopPropagation();
    const store = useKeyboardStore.getState();
    store.selectHole({ side: hole.side, id: hole.id });
    store.openEditMenu();
    armDirectDrag(e.nativeEvent, { kind: 'foot', isSelected: () => true, select: () => undefined });
  };
  const sel = targets.find((t) => selected !== null && t.hole.side === selected.side && t.hole.id === selected.id);
  /** A drag's end: the hole written where it was let go, a click's travel left alone. */
  const release = (at: FootPlane | null) => {
    setPreview(null);
    if (at === null || !sel) return;
    const moved = Math.hypot(at.x - sel.target.at.x, at.y - sel.target.at.y);
    if (moved >= CLICK_TRAVEL_MM) useKeyboardStore.getState().moveHole({ side: sel.hole.side, id: sel.hole.id }, sel.placeOf(at));
  };

  return (
    <>
      {(['left', 'right'] as const).map((side) => {
        const transform = transformOf(side);
        return (
          <group key={`holes_${side}`} position={transform.position} rotation={transform.rotation} scale={transform.scale}>
            {targets.filter((t) => t.hole.side === side).map((t) => {
              const key = holeKey(t.hole);
              // While its drag runs the dot stands where the drag has it, on its plane.
              const centre = preview?.key === key
                ? new THREE.Vector3(preview.at.x, preview.at.y, t.target.z).applyMatrix4(t.target.frame).applyMatrix4(halfMatrixOf(transform).invert())
                : t.centre;
              const isSelected = sel?.hole === t.hole;
              const isHovered = hovered === key;
              return (
                <HoleDot
                  key={key}
                  centre={centre}
                  geometry={unitSphereGeo}
                  isSelected={isSelected}
                  isHovered={isHovered}
                  color={toneColorOf(colors, toneOf({ kind: 'hole', side, holeId: t.hole.id }))}
                  face={{ shape: t.hole.shape, sizeMm: t.hole.sizeMm, turn: new THREE.Quaternion().setFromRotationMatrix(halfMatrixOf(transform).invert().multiply(t.target.frame)) }}
                  onDown={(e) => onDown(e, t.hole)}
                  onHover={(on) => setHovered(on ? key : null)}
                />
              );
            })}
            {boreTargets.filter((t) => t.hole.side === side).map((t) => {
              const key = `bore_${holeKey(t.hole)}`;
              return (
                <BoreDot
                  key={key}
                  hole={t.hole}
                  centre={t.centre}
                  geometry={unitSphereGeo}
                  isHovered={hovered === key}
                  colors={colors}
                  toneOf={toneOf}
                  face={{ shape: t.hole.shape, sizeMm: t.hole.sizeMm, turn: new THREE.Quaternion().setFromRotationMatrix(halfMatrixOf(transform).invert().multiply(t.target.frame)) }}
                  onHover={(on) => setHovered(on ? key : null)}
                />
              );
            })}
          </group>
        );
      })}
      {sel && tool !== 'rotate' && (
        <FootGizmo
          target={sel.target}
          showHandles={tool === 'translate'}
          orbitControlsRef={orbitControlsRef}
          onDrag={(at) => setPreview({ key: holeKey(sel.hole), at })}
          onRelease={release}
        />
      )}
    </>
  );
};

/** A craft's holes: a dot on each, and the gizmo on the selected one (see the header). `frames`: each panel's frame as
 * the scene draws it, in the world. */
export const CraftHoleGizmo: React.FC<{
  frames: ReadonlyMap<SmidBoxFace, THREE.Matrix4>;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}> = ({ frames, orbitControlsRef }) => {
  const file = useCraftStore((s) => s.open?.file ?? null);
  const selectedId = useCraftStore((s) => s.selectedHoleId);
  const tool = useKeyboardStore((s) => s.transformTool);
  const colors = useEditGizmoColors();
  const craftToneOf = useCraftHoleTones();
  const [hovered, setHovered] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ id: string; at: FootPlane } | null>(null);
  const unitSphereGeo = useMemo(() => new THREE.SphereGeometry(1, 16, 16), []);
  useEffect(() => () => unitSphereGeo.dispose(), [unitSphereGeo]);
  if (file === null) return null;

  const targets: { face: SmidBoxFace; id: string; shape: 'circle' | 'square'; sizeMm: number; plane: HolePlaneTarget }[] = facePanelsOf(file.panels).flatMap(({ face, panel }) => {
    const frame = frames.get(face);
    return frame ? (panel.cutter ?? []).map((h) => ({ face, id: h.id, shape: h.shape, sizeMm: h.sizeMm, plane: craftHolePlaneTargetOf(h, frame) })) : [];
  });
  if (targets.length === 0) return null;
  const sel = targets.find((t) => t.id === selectedId);

  const onDown = (e: ThreeEvent<PointerEvent>, face: SmidBoxFace, id: string) => {
    e.stopPropagation();
    useCraftStore.getState().chooseHole(face, id);
    useKeyboardStore.getState().openEditMenu();
    armDirectDrag(e.nativeEvent, { kind: 'foot', isSelected: () => true, select: () => undefined });
  };
  /** A drag's end: the hole written where it was let go, a click's travel left alone. */
  const release = (at: FootPlane | null) => {
    setPreview(null);
    if (at === null || !sel) return;
    const moved = Math.hypot(at.x - sel.plane.target.at.x, at.y - sel.plane.target.at.y);
    if (moved >= CLICK_TRAVEL_MM) placeSelectedCraftHole(sel.plane.placeOf(at));
  };

  return (
    <>
      {targets.map((t) => {
        const { frame, at, z } = t.plane.target;
        const p = preview?.id === t.id ? preview.at : at;
        return (
          <HoleDot
            key={t.id}
            centre={new THREE.Vector3(p.x, p.y, z).applyMatrix4(frame)}
            geometry={unitSphereGeo}
            isSelected={sel?.id === t.id}
            isHovered={hovered === t.id}
            color={toneColorOf(colors, craftToneOf(craftPanelNameOf(file, t.face), holeNameOf({ shape: t.shape, id: t.id })))}
            face={{ shape: t.shape, sizeMm: t.sizeMm, turn: new THREE.Quaternion().setFromRotationMatrix(frame) }}
            onDown={(e) => onDown(e, t.face, t.id)}
            onHover={(on) => setHovered(on ? t.id : null)}
          />
        );
      })}
      {sel && tool !== 'rotate' && (
        <FootGizmo
          target={sel.plane.target}
          showHandles={tool === 'translate'}
          orbitControlsRef={orbitControlsRef}
          onDrag={(at) => setPreview({ id: sel.id, at })}
          onRelease={release}
        />
      )}
    </>
  );
};
