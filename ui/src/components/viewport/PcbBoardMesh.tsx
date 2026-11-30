/**
 * PcbBoardMesh -- PCB board substrate mesh renderer.
 *
 * Loads canonical per-side GLB files produced by Scripts/board_import/board_import_model.py.
 * GLBs are pre-centered and pre-mirrored -- no runtime coordinate transforms
 * are applied here. Left and right files are distinct geometry; scale is always [1,1,1].
 *
 * Coordinate frame: GLB geometry is centered at (0,0) XY with the PCB bottom at Z=0.
 * Includes React error boundary to catch fetch/parse failures gracefully without
 * crashing the Canvas.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { validatePcbGlbThickness } from '@/data/modelDimensions';

// =============================================================================
// Type Definitions
// =============================================================================

export interface PcbBoardMeshProps {
  /** Canonical per-side GLB path served as a Vite static asset. */
  glbPath: string;
  side: 'left' | 'right' | 'center';
  material?: THREE.Material;
  fallback?: React.ReactNode;
  /**
   * The board's own declared `geometry.dimensions.<side>.thicknessMm`
   * (`pcbThicknessMmFor`). Every loaded PCB GLB is validated against it here,
   * at the load boundary -- models are the placement truth, and a mismatch
   * beyond the locked 0.05mm tolerance is a data bug that fails loudly rather
   * than being silently absorbed by placement math. Optional only so a caller
   * with no board context (a bare preview) does not have to fabricate one;
   * every real board load supplies it.
   */
  expectedThicknessMm?: number;
  /** Human-readable id for the thrown error, e.g. `"lily58-pro-left"`. */
  partLabel?: string;
}

interface PcbLoadingPlaceholderProps {
  material?: THREE.Material;
}

// =============================================================================
// The PCB substrate's material
// =============================================================================

/** The `--pcb-mask` token's colour string off the document root (three.js cannot resolve `var(...)`). */
function readPcbMaskColour(): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'white';
  return getComputedStyle(document.documentElement).getPropertyValue('--pcb-mask').trim() || 'white';
}

/** The substrate's finish: the theme's solder mask colour, matte and non-metallic. */
const DEFAULT_PCB_MATERIAL = new THREE.MeshStandardMaterial({
  color: readPcbMaskColour(),
  roughness: 0.8,
  metalness: 0.1,
});

/**
 * Gives every mesh of a loaded PCB model the app's own substrate finish: the theme's solder mask colour
 * (`--pcb-mask`), matte and non-metallic. The colour is the app's, never the file's: a PCB's GLB may carry baked
 * vertex colours or none, and both show the one colour. The finish is set here because a GLB primitive with no
 * material entry loads as three's default material, fully metallic and fully rough, which this scene's lighting
 * (no environment map) draws as solid black.
 *
 * Each mesh gets its own clone of its material, never the loader's shared instance.
 */
function applyPcbSubstrateFinish(root: THREE.Object3D): void {
  // Read when a model is finished, not when this module loads: the stylesheet may not be in yet then.
  const mask = new THREE.Color(readPcbMaskColour());
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mesh = obj;
    const fix = (mat: THREE.Material): THREE.Material => {
      const cloned = mat.clone();
      if (cloned instanceof THREE.MeshStandardMaterial) {
        cloned.color.copy(mask);
        cloned.vertexColors = false;
        cloned.roughness = DEFAULT_PCB_MATERIAL.roughness;
        cloned.metalness = DEFAULT_PCB_MATERIAL.metalness;
      }
      return cloned;
    };
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(fix)
      : fix(mesh.material);
  });
}

// =============================================================================
// Error Boundary
// =============================================================================

interface ErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  prevKey?: string;
}

class PcbErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, prevKey: props.resetKey };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState
  ): ErrorBoundaryState | null {
    if (props.resetKey !== state.prevKey) {
      return { hasError: false, prevKey: props.resetKey };
    }
    return null;
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

// =============================================================================
// Loading placeholder
// =============================================================================

const PcbLoadingPlaceholder: React.FC<PcbLoadingPlaceholderProps> = () => {
  return null;
};

// =============================================================================
// Inner component -- loaded inside Suspense
// =============================================================================

const PcbBoardMeshInner: React.FC<PcbBoardMeshProps> = ({ glbPath, expectedThicknessMm, partLabel }) => {
  const gltf = useLoader(GLTFLoader, glbPath);

  // Validated at the load boundary, before the scene is cloned or
  // rendered -- models are the placement truth. No default, no
  // warn-and-continue: a mismatch throws (caught by `PcbErrorBoundary` above,
  // so a bad asset never silently renders).
  if (expectedThicknessMm !== undefined) {
    validatePcbGlbThickness(partLabel ?? glbPath, gltf.scene, expectedThicknessMm);
  }

  // Clone the scene so each mount gets its own object graph, and give it the app's substrate finish.
  const scene = React.useMemo(() => {
    const cloned = gltf.scene.clone(true);
    applyPcbSubstrateFinish(cloned);
    return cloned;
  }, [gltf.scene]);

  React.useEffect(() => {
    return () => {
      // Dispose cloned geometries and materials on unmount.
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    };
  }, [scene]);

  // No runtime mirroring -- left and right GLBs are distinct pre-mirrored files.
  return <primitive object={scene} castShadow receiveShadow />;
};

// =============================================================================
// Main Component: PcbBoardMesh
// =============================================================================

export const PcbBoardMesh: React.FC<PcbBoardMeshProps> = (props) => {
  if (!props.glbPath) return null;

  const fallbackNode =
    props.fallback !== undefined ? props.fallback : <PcbLoadingPlaceholder />;

  return (
    <PcbErrorBoundary
      key={props.glbPath}
      resetKey={props.glbPath}
      fallback={fallbackNode}
    >
      <React.Suspense fallback={fallbackNode}>
        <PcbBoardMeshInner {...props} />
      </React.Suspense>
    </PcbErrorBoundary>
  );
};
