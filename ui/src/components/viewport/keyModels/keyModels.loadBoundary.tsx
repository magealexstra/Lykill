/**
 * What every drawn model loads inside (a key's switch, keycap and socket, a part's GLB, its mount and its cap): a
 * Suspense that draws nothing while the GLB resolves, under an error boundary that draws the model's box in its place
 * when it fails to load or validate (the loader's `fallback`: the dimensions the app plans with, in the amber token,
 * translucent, as clickable and lit as the model) and names the failure in the collisions bar (`model_unloaded`: the
 * half, the model and the error), so a bad model never takes the viewport down, is never left out and never fails
 * unseen. One line per half and model however many keys draw it; the line clears when the last boundary holding it
 * unmounts. A model drawn where the half's bar is not shown (a craft's switch) hands its line to its own bar (`report`).
 * A boundary is keyed by its subject, so a key that changes to another model starts clean.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { errorText, setBuildFailures } from '../validation/caseFailures';
import { halfName } from '../validation/halfName';
import { highlightGlowOf, type ModelGlow, type ModelHighlight } from './keyModels.highlight';
import { useKeyPaletteTokens } from './keyModels.paletteTokens';

interface ModelLoadBoundaryProps {
  /** The half the model is drawn on, whose bar line it is. */
  side: 'left' | 'right';
  /** The model as the bar's line names it (`the MX switch model`, `part mcu_1's model /assets/...`). */
  subject: string;
  /** Where the line goes in place of the half's bar (a craft's switch, whose bar is the craft's): handed the line when the
   * model fails, null when the boundary unmounts; absent, the half's bar. */
  report?: (line: string | null) => void;
  /** What is drawn in the model's place when it fails: its box (`ModelBox`), called only then; `null` where the box
   * cannot be made. */
  fallback: () => React.ReactNode;
  children: React.ReactNode;
}

/** How many mounted boundaries hold each half's line for a model, by `side|subject`. */
const holders = new Map<string, number>();

const slotOf = (subject: string): string => `model|${subject}`;

function holdLine(side: 'left' | 'right', subject: string, error: unknown): void {
  const key = `${side}|${subject}`;
  holders.set(key, (holders.get(key) ?? 0) + 1);
  setBuildFailures(side, slotOf(subject), [{ kind: 'model_unloaded', message: `${halfName(side)}:${subject} is drawn as its box: ${errorText(error)}`, keyIds: [] }]);
}

function releaseLine(side: 'left' | 'right', subject: string): void {
  const key = `${side}|${subject}`;
  const left = (holders.get(key) ?? 0) - 1;
  if (left > 0) {
    holders.set(key, left);
    return;
  }
  holders.delete(key);
  setBuildFailures(side, slotOf(subject), []);
}

class ModelErrorBoundary extends React.Component<ModelLoadBoundaryProps, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    const { report, side, subject } = this.props;
    if (report) report(`${subject} is drawn as its box: ${errorText(error)}`);
    else holdLine(side, subject, error);
  }

  componentWillUnmount() {
    if (!this.state.hasError) return;
    const { report, side, subject } = this.props;
    if (report) report(null);
    else releaseLine(side, subject);
  }

  render() {
    return this.state.hasError ? this.props.fallback() : this.props.children;
  }
}

export const ModelLoadBoundary: React.FC<ModelLoadBoundaryProps> = ({ side, subject, report, fallback, children }) => (
  <ModelErrorBoundary key={`${side}|${subject}`} side={side} subject={subject} report={report} fallback={fallback}>
    <React.Suspense fallback={null}>{children}</React.Suspense>
  </ModelErrorBoundary>
);

/** A rectangle in plan, mm. */
interface PlanRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** A solid of two parallel plan rectangles, `base` at `z0` and `top` at `z1`: a box where they are equal, a frustum
 * where the top is smaller. */
function slabGeometry(base: PlanRect, top: PlanRect, z0: number, z1: number): THREE.BufferGeometry {
  const ring = (r: PlanRect, z: number): number[] => [r.minX, r.minY, z, r.maxX, r.minY, z, r.maxX, r.maxY, z, r.minX, r.maxY, z];
  const index = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    index.push(i, j, j + 4, i, j + 4, i + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...ring(base, z0), ...ring(top, z1)], 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const centredRect = (width: number, length: number): PlanRect => ({ minX: -width / 2, minY: -length / 2, maxX: width / 2, maxY: length / 2 });

const BOX_OPACITY = 0.45;

interface ModelBoxProps {
  base: PlanRect;
  top: PlanRect;
  z0: number;
  z1: number;
  /** The model's highlight, lit as the model would be (`highlightGlowOf`). */
  highlight?: ModelHighlight;
  /** A glow already worked out (a keycap's own state colours); over `highlight`. */
  glow?: ModelGlow | null;
}

/** A missing model's box: translucent, in the deficit amber token, with its edges, and a glow where the model would
 * have one. It takes the pointer as the model does: its owner's group carries the handlers. */
const ModelBox: React.FC<ModelBoxProps> = ({ base, top, z0, z1, highlight, glow }) => {
  const tokens = useKeyPaletteTokens();
  const geometry = useMemo(() => slabGeometry(base, top, z0, z1), [base, top, z0, z1]);
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry), [geometry]);
  useEffect(() => () => { geometry.dispose(); edges.dispose(); }, [geometry, edges]);
  const lit = glow !== undefined ? glow : highlight ? highlightGlowOf(tokens, highlight) : null;
  return (
    <group>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={tokens.deficit}
          emissive={lit ? lit.color : tokens.deficit}
          emissiveIntensity={lit ? lit.intensity : 0}
          transparent
          opacity={BOX_OPACITY}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <lineSegments geometry={edges} raycast={() => null}>
        <lineBasicMaterial color={tokens.deficit} />
      </lineSegments>
    </group>
  );
};

/** The two corners of a box in the frame it is drawn in, mm. */
export interface BoxCorners {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
}

/** A missing model's box: `box`, in the frame the model is drawn in (a switch, a socket, a part or its mount). */
export const BoxFallback: React.FC<{ box: BoxCorners; highlight?: ModelHighlight }> = ({ box, highlight }) => {
  const [minX, minY, z0] = box.min;
  const [maxX, maxY, z1] = box.max;
  const rect = useMemo<PlanRect>(() => ({ minX, minY, maxX, maxY }), [minX, minY, maxX, maxY]);
  return <ModelBox base={rect} top={rect} z0={z0} z1={z1} highlight={highlight} />;
};

/** A missing keycap's frustum, on the skirt's centre: the skirt's and the top's plan sizes (x along the cap, y across)
 * and its height over the skirt. */
export const FrustumFallback: React.FC<{ skirtX: number; skirtY: number; topX: number; topY: number; heightMm: number; glow: ModelGlow }> = ({
  skirtX, skirtY, topX, topY, heightMm, glow,
}) => {
  const base = useMemo(() => centredRect(skirtX, skirtY), [skirtX, skirtY]);
  const top = useMemo(() => centredRect(topX, topY), [topX, topY]);
  return <ModelBox base={base} top={top} z0={0} z1={heightMm} glow={glow} />;
};
