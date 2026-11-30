/**
 * ViewportAxisCompass.tsx -- the bottom-left viewport axis compass.
 *
 * A read-only camera-aligned widget: three thin line arms through a common
 * origin, an origin sphere, and six Blender-style end-cap discs -- a filled
 * disc carrying the axis letter (X/Y/Z, no sign glyph) at the positive end,
 * a hollow ring (same axis color, no letter) at the negative end. Colors
 * are shared with `SelectionGizmo/SelectionGizmo.view.tsx`'s drei `TransformControls` handles
 * exactly (see `--axis-x/-y/-z` in `tokens.css`). It writes no store value:
 * it is a frame-of-reference indicator.
 *
 * Mounted inside `<Canvas>` via drei `GizmoHelper`, which itself keeps the
 * compass's on-screen orientation synced to the inverse of the main
 * camera's rotation every frame -- that is what makes the compass "rotate
 * with the camera" as the user orbits. This component only supplies the
 * *content* orientation on top of that, and it orients the user only: it has
 * no frame of its own to set and reads none. With a key selected it shows the
 * Board frame of that key (`frameQuaternionOf`, the one frame definition the
 * gizmo, the nudge card and the hotkeys read: the half's rotation with the
 * key's pose turn about Y); with a part selected, the Board frame of the part's
 * half; with nothing selected, World (the desk).
 *
 * Depth sorting: each disc is a drei `Html` overlay, which
 * already computes a per-frame CSS `z-index` from the disc's distance to
 * GizmoHelper's own fixed orthographic camera (`objectZIndex()` in
 * `@react-three/drei/web/Html.js`, mapped through the `zIndexRange` prop --
 * nearer objects get a higher z-index). `zIndexRange` is left at its
 * library default (`[16777271, 0]`; `[0, 0]` would collapse that mapping to
 * a constant), so the end nearer the camera draws on top with no sorting
 * code here.
 *
 * Depth cue: `AxisCompassDepthCue` mirrors that same
 * near/far judgment as a per-frame opacity + scale fade using the exact
 * distance-to-camera formula `Html`'s own `objectZIndex()` uses
 * (`el.matrixWorld` position vs. `camera.matrixWorld` position, Euclidean
 * distance) -- it is mounted as a child of the rotated `<group>` so its
 * `useFrame`/camera resolve to GizmoHelper's own portalled (drei `Hud`)
 * scene and fixed orthographic camera, not the main scene camera. It
 * writes six style updates directly to disc DOM refs (no React state, no
 * re-render) each frame.
 *
 * Strictly zero emojis. 100% strict TypeScript. Zero hardcoded color
 * literals -- every color traces back to a CSS custom property.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GizmoHelper, Html, Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Euler, Vector3, type Group } from 'three';
import type { HalfTransform } from './assemblyViewerTransforms';
import type { KeyNode } from '@/types/keyboardTypes';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectedPartOf } from '@/stores/keyboardStore/selectionActions';
import { frameQuaternionOf } from '@/stores/keyboardStore/selectionActions/selectionActions.frames';
import { shownKeyFramesOf, shownPartFrameOf, type ShownKeyPoses } from './SelectionGizmo';

export interface ViewportAxisCompassProps {
  selectedKeyId: string | null;
  leftHalfTransform: HalfTransform;
  rightHalfTransform: HalfTransform;
  leftNodes: KeyNode[];
  rightNodes: KeyNode[];
}

interface AxisCompassColors {
  x: string;
  y: string;
  z: string;
  origin: string;
}

// Unit-space geometry, scaled on-screen by GROUP_SCALE so the whole widget
// reads at a glance. The disc DOM size below is independent of this (Html
// discs keep a fixed pixel size regardless of camera distance), so this
// constant controls only how far apart the six end caps sit from the
// shared origin.
const GROUP_SCALE = 84;
const ORIGIN_RADIUS = 0.06;
// The arms' width, px.
const LINE_WIDTH = 2;

// Disc end-cap sizing, in real CSS pixels (Html content is a DOM overlay,
// not scaled by GROUP_SCALE): sized so the discs read as end caps rather
// than the dominant shape, each with a thin outline in the canvas
// background token so it separates from the arm passing near it.
const DISC_DIAMETER_PX = 22;
const DISC_RADIUS_PX = DISC_DIAMETER_PX / 2;
const DISC_BORDER_PX = 2.5;
const DISC_OUTLINE_PX = 1;
// Negative-end (ring) discs get a faint fill of their own axis
// color instead of fully transparent, via `color-mix` (no literal alpha
// color -- stays token-driven through `colorVar`).
const RING_FILL_AXIS_PCT = 20;

// The per-frame depth cue: the end farther from the compass's own
// (fixed, orthographic) camera fades and shrinks slightly; the near end
// stays at full opacity/scale. See `AxisCompassDepthCue` below.
const DEPTH_FAR_OPACITY = 0.6;
const DEPTH_FAR_SCALE = 0.85;
const DEPTH_NEAR_OPACITY = 1;
const DEPTH_NEAR_SCALE = 1;

// Each arm's `Line` segment stops at the disc edge instead of
// passing through it. Local unit-space coordinates here are multiplied by
// `GROUP_SCALE` before hitting the screen (GizmoHelper's portalled scene
// is itself in on-screen pixels -- see `COMPASS_WIDGET_FOOTPRINT_PX` below),
// so shortening a direction vector of length 1 by this fraction pulls its
// on-screen endpoint in by exactly `DISC_RADIUS_PX` screen pixels, i.e. to
// the disc's edge rather than its center.
const LINE_END_SHORTEN_FACTOR = 1 - DISC_RADIUS_PX / GROUP_SCALE;

// GizmoHelper margin: screen px from the bottom-left corner to the compass's own origin.
const COMPASS_MARGIN: [number, number] = [115, 165];

/**
 * Resolves a CSS custom property on the document root to a real color
 * string three.js can parse (it cannot resolve `var(...)` itself). Falls
 * back to a second, already-established token -- never to a literal -- so
 * even the degraded path stays token-driven. `fallback` is only expected
 * to fire if `tokens.css` failed to load at all, which the app never does
 * in practice; the final `'white'` is a CSS keyword (not a hex/rgb/hsl
 * literal) reserved for that unreachable edge case.
 */
function readCssColor(varName: string, fallbackVarName: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'white';
  const styles = getComputedStyle(document.documentElement);
  const primary = styles.getPropertyValue(varName).trim();
  if (primary) return primary;
  const fallback = styles.getPropertyValue(fallbackVarName).trim();
  return fallback || 'white';
}

function useAxisCompassColors(): AxisCompassColors {
  const [colors, setColors] = useState<AxisCompassColors>({
    x: 'white',
    y: 'white',
    z: 'white',
    origin: 'white',
  });

  useEffect(() => {
    setColors({
      x: readCssColor('--axis-x', '--nordic-coral'),
      y: readCssColor('--axis-y', '--nordic-sage'),
      z: readCssColor('--axis-z', '--nordic-blue'),
      origin: readCssColor('--nordic-pastel', '--nordic-wool'),
    });
  }, []);

  return colors;
}

interface AxisDefinition {
  key: 'x' | 'y' | 'z';
  dir: [number, number, number];
  letter: string;
}

const AXES: AxisDefinition[] = [
  { key: 'x', dir: [1, 0, 0], letter: 'X' },
  { key: 'y', dir: [0, 1, 0], letter: 'Y' },
  { key: 'z', dir: [0, 0, 1], letter: 'Z' },
];

interface AxisCapDiscProps {
  position: [number, number, number];
  colorVar: string;
  variant: 'filled' | 'ring';
  letter: string;
  registerDiv: (el: HTMLDivElement | null) => void;
}

/**
 * A single Blender-style end-cap disc, rendered as a real DOM overlay via
 * drei `Html`. `sprite` keeps it always facing the compass's own camera
 * (a billboard) regardless of the parent group's rotation. Colors are read live from the CSS
 * custom property by the browser (`var(...)` resolves natively in a DOM
 * style, unlike inside three.js materials) so no resolved-color plumbing
 * is needed here. `zIndexRange` is intentionally left at the Html default
 * so depth sorting (see file header) is active.
 *
 * `registerDiv` hands the inner div's ref up to `ViewportAxisCompass` so
 * `AxisCompassDepthCue` can write per-frame opacity/scale directly to it
 * without React state or a re-render.
 */
const AxisCapDisc: React.FC<AxisCapDiscProps> = ({ position, colorVar, variant, letter, registerDiv }) => (
  <Html position={position} center sprite occlude={false} pointerEvents="none">
    <div
      ref={registerDiv}
      className="flex items-center justify-center rounded-full font-mono text-xs font-extrabold select-none"
      style={{
        width: DISC_DIAMETER_PX,
        height: DISC_DIAMETER_PX,
        background:
          variant === 'filled'
            ? `var(${colorVar})`
            : `color-mix(in srgb, var(${colorVar}) ${RING_FILL_AXIS_PCT}%, transparent)`,
        border: `${DISC_BORDER_PX}px solid var(${colorVar})`,
        boxShadow: `0 0 0 ${DISC_OUTLINE_PX}px var(--nordic-void)`,
        color: 'var(--nordic-void)',
        opacity: DEPTH_NEAR_OPACITY,
        transform: `scale(${DEPTH_NEAR_SCALE})`,
        transition: 'opacity 0.15s ease, transform 0.15s ease',
      }}
    >
      {letter}
    </div>
  </Html>
);

interface AxisArmProps {
  dir: [number, number, number];
  color: string;
  colorVar: string;
  letter: string;
  registerPosDiv: (el: HTMLDivElement | null) => void;
  registerNegDiv: (el: HTMLDivElement | null) => void;
}

const AxisArm: React.FC<AxisArmProps> = ({ dir, color, colorVar, letter, registerPosDiv, registerNegDiv }) => {
  const positiveEnd: [number, number, number] = dir;
  const negativeEnd: [number, number, number] = [-dir[0], -dir[1], -dir[2]];
  // The line itself stops short of the full unit-vector reach so
  // it ends at the disc's edge, not its center -- see
  // `LINE_END_SHORTEN_FACTOR` above for the pixel-accurate derivation.
  const positiveLineEnd: [number, number, number] = [
    dir[0] * LINE_END_SHORTEN_FACTOR,
    dir[1] * LINE_END_SHORTEN_FACTOR,
    dir[2] * LINE_END_SHORTEN_FACTOR,
  ];
  const negativeLineEnd: [number, number, number] = [
    -positiveLineEnd[0],
    -positiveLineEnd[1],
    -positiveLineEnd[2],
  ];

  return (
    <>
      <Line points={[negativeLineEnd, positiveLineEnd]} color={color} lineWidth={LINE_WIDTH} />
      <AxisCapDisc
        position={positiveEnd}
        colorVar={colorVar}
        variant="filled"
        letter={letter}
        registerDiv={registerPosDiv}
      />
      <AxisCapDisc
        position={negativeEnd}
        colorVar={colorVar}
        variant="ring"
        letter=""
        registerDiv={registerNegDiv}
      />
    </>
  );
};

type AxisEndKey = `${'x' | 'y' | 'z'}-${'pos' | 'neg'}`;

// Scratch vectors reused every frame by `AxisCompassDepthCue` -- allocated
// once at module scope so the per-frame depth cue never allocates.
const depthCameraPos = new Vector3();
const depthPosVec = new Vector3();
const depthNegVec = new Vector3();

function applyDepthStyle(el: HTMLDivElement | null | undefined, isNear: boolean): void {
  if (!el) return;
  el.style.opacity = String(isNear ? DEPTH_NEAR_OPACITY : DEPTH_FAR_OPACITY);
  el.style.transform = `scale(${isNear ? DEPTH_NEAR_SCALE : DEPTH_FAR_SCALE})`;
}

interface AxisCompassDepthCueProps {
  groupRef: React.RefObject<Group>;
  discRefs: React.MutableRefObject<Partial<Record<AxisEndKey, HTMLDivElement | null>>>;
}

/**
 * The depth cue. Mounted as a child of the rotated `<group>` so its
 * `useFrame` callback resolves to GizmoHelper's own portalled (drei `Hud`)
 * scene and fixed orthographic camera -- the same camera `Html`'s
 * `objectZIndex()` already depth-sorts discs against (see file header) --
 * rather than the main scene's camera. Each frame it walks the six axis
 * ends, transforms each end's local position through the (already
 * rotated + scaled) group's current world matrix, and compares Euclidean
 * distance to that camera: the nearer end of each axis stays full
 * opacity/scale, the farther one fades per `DEPTH_FAR_OPACITY`/
 * `DEPTH_FAR_SCALE`. Writes go straight to the disc DOM refs (no React
 * state), so this never triggers a re-render.
 */
const AxisCompassDepthCue: React.FC<AxisCompassDepthCueProps> = ({ groupRef, discRefs }) => {
  useFrame(({ camera }) => {
    const group = groupRef.current;
    if (!group) return;
    group.updateWorldMatrix(true, false);
    camera.getWorldPosition(depthCameraPos);

    for (const axis of AXES) {
      depthPosVec.set(axis.dir[0], axis.dir[1], axis.dir[2]);
      group.localToWorld(depthPosVec);
      const distPos = depthPosVec.distanceTo(depthCameraPos);

      depthNegVec.set(-axis.dir[0], -axis.dir[1], -axis.dir[2]);
      group.localToWorld(depthNegVec);
      const distNeg = depthNegVec.distanceTo(depthCameraPos);

      const posIsNear = distPos <= distNeg;
      applyDepthStyle(discRefs.current[`${axis.key}-pos`], posIsNear);
      applyDepthStyle(discRefs.current[`${axis.key}-neg`], !posIsNear);
    }
  });

  return null;
};

/**
 * The compass's content rotation: the Board frame (`frameQuaternionOf`) of the selected key, else of the selected
 * part (its half's), or World (identity) with none selected or drawn.
 */
function resolveCompassRotation(
  selectedKeyId: string | null,
  part: SelectedPart | null,
  shown: ShownKeyPoses,
): [number, number, number] {
  const frame = selectedKeyId ? shownKeyFramesOf([selectedKeyId], shown)[0] : part ? shownPartFrameOf(useKeyboardStore.getState(), part, shown) : undefined;
  if (!frame) return [0, 0, 0];
  const e = new Euler().setFromQuaternion(frameQuaternionOf(frame, 'board'), 'XYZ');
  return [e.x, e.y, e.z];
}

export const ViewportAxisCompass: React.FC<ViewportAxisCompassProps> = ({
  selectedKeyId,
  leftHalfTransform,
  rightHalfTransform,
  leftNodes,
  rightNodes,
}) => {
  const colors = useAxisCompassColors();
  const part = useKeyboardStore((s) => (s.selectedKeyId ? null : selectedPartOf(s)));
  const shown = useMemo(
    () => ({ leftNodes, rightNodes, leftTransform: leftHalfTransform, rightTransform: rightHalfTransform }),
    [leftNodes, rightNodes, leftHalfTransform, rightHalfTransform],
  );
  const groupRotation = resolveCompassRotation(selectedKeyId, part, shown);

  const groupRef = useRef<Group>(null);
  const discElRefs = useRef<Partial<Record<AxisEndKey, HTMLDivElement | null>>>({});

  return (
    <GizmoHelper alignment="bottom-left" margin={COMPASS_MARGIN}>
      <group ref={groupRef} scale={GROUP_SCALE} rotation={groupRotation}>
        <mesh>
          <sphereGeometry args={[ORIGIN_RADIUS, 12, 12]} />
          <meshBasicMaterial color={colors.origin} toneMapped={false} />
        </mesh>
        {AXES.map((axis) => (
          <AxisArm
            key={axis.key}
            dir={axis.dir}
            color={colors[axis.key]}
            colorVar={`--axis-${axis.key}`}
            letter={axis.letter}
            registerPosDiv={(el) => {
              discElRefs.current[`${axis.key}-pos`] = el;
            }}
            registerNegDiv={(el) => {
              discElRefs.current[`${axis.key}-neg`] = el;
            }}
          />
        ))}
        <AxisCompassDepthCue groupRef={groupRef} discRefs={discElRefs} />
      </group>
    </GizmoHelper>
  );
};
